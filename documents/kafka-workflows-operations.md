# Vận hành đồng bộ khoản thu qua Kafka

## Triển khai

Booking và Payment cần `KAFKA_ENABLED=true`, `KAFKA_MODE=BOTH` và cùng danh sách `KAFKA_BROKERS`. Từ thư mục `server`, kiểm tra biến `KAFKA_INIT_BROKERS` rồi chạy `npm run kafka:init` trên đúng cụm để tạo topic, DLT và replay theo [cấu hình Kafka](../server/README.md).

| Topic                                   | Nhóm nhận | Khóa        |
| --------------------------------------- | --------- | ----------- |
| `payment.command.adjust-collections.v1` | `payment` | `bookingId` |
| `payment.event.collections-adjusted.v1` | `booking` | `bookingId` |

Dừng mọi phiên bản Booking còn chạy bộ đồng bộ cũ trước khi nâng cấp. Sao lưu hai cơ sở dữ liệu. Chạy migration Payment 0062 trước rồi khởi động Payment mới. Migration Booking 0086 chuyển các bản ghi đang chờ sang `payment_adjustment_outbox` theo thứ tự ID riêng từng đơn rồi bỏ bảng cũ. Kiểm tra số lệnh, mã đơn và thứ tự sau chuyển đổi trước khi bật Booking mới. Không chạy đồng thời hai đường đồng bộ. Nếu đã có lệnh mới hoặc đã có kết quả, cần đối chiếu cả hai cơ sở dữ liệu trước khi hạ phiên bản.

## Theo dõi và khôi phục

1. Tra cứu đơn trên Dashboard. Đối chiếu số tiền, hạn giữ chỗ, trạng thái đơn, yêu cầu hủy và các giao dịch đã nhận. Trong lúc chờ, hướng dẫn khách không chuyển tiền theo QR đã lưu. Tạo QR và khởi tạo hoàn tiền vẫn dùng gRPC.
2. Phân biệt trạng thái đồng bộ với trạng thái thanh toán. `pending` chờ kết quả, `failed` là lỗi gửi đang được thử lại, `requires_intervention` cần nhân viên kiểm tra. Dòng cảnh báo biến mất khi đã `synced`. Nếu đã nhận tiền sai điều kiện, xử lý trong Đối soát. Không tự hoàn tiền.
3. Kiểm tra broker và độ trễ của từng nhóm. Booking chờ 30 giây sau lần phát thành công trước khi gửi lại cùng lệnh nếu thiếu kết quả. Lỗi gửi dùng thời gian chờ tăng dần của Outbox. `BOOKING_SAGA_SYNC_ATTEMPTS` mặc định 10. Khi hết lượt, hệ thống gửi thông báo theo quyền. Người thử lại khoản thu ngoài Saga cần quyền xem Thanh toán và `payment.sync`. Với Saga, cần `saga.read`, `saga.retry` và quyền nghiệp vụ của bước. Xác minh kết quả cần `saga.resolve` cùng quyền nghiệp vụ.
4. Đối chiếu theo thứ tự tăng dần bằng các truy vấn chỉ đọc sau. Tham số `$1` là UUID của đơn. Chạy truy vấn đầu tại Booking và truy vấn sau tại Payment.

```sql
SELECT sequence, id, process_id, status, attempts, next_attempt_at, command_key
FROM payment_adjustment_outbox
WHERE booking_id = $1
ORDER BY sequence;

SELECT sequence, command_id, result IS NOT NULL AS applied
FROM payment_adjustments
WHERE booking_id = $1
ORDER BY sequence;
```

5. Nếu thiếu phiên bản, khôi phục phiên bản thấp nhất trước. Khi Payment đã áp dụng nhưng Booking chưa nhận, dùng **Thử lại** cho lệnh gốc. Payment trả kết quả đã lưu. Nếu phải xử lý DLT, kiểm tra nguyên nhân và phiên bản dữ liệu trước, dùng topic `<topic>.<group>.replay` của đúng nhóm với thông điệp gốc. Giữ khóa phân vùng, mã lệnh, số thứ tự, mã tiến trình và mã tương quan. Không tạo mã mới, sửa trạng thái trực tiếp hoặc phát lại toàn bộ nhóm.
6. Xác nhận đã hết dòng chờ và không có giao dịch cần đối soát. Kiểm tra đúng bước và đúng Saga con, không chuyển chỗ lại. Chỉ dùng QR mới khi đơn còn hiệu lực và còn số tiền phải thu.

## Bằng chứng kiểm thử tại môi trường cục bộ

Các suite Payment chạy qua PostgreSQL với schema riêng, broker Kafka thật và topic, nhóm thử nghiệm riêng. Mô phỏng nhà cung cấp thanh toán. Không dừng cụm broker dùng chung.

| Tiêu chí | Kiểm tra                                                                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 15       | `booking-payment-http` dừng consumer điều chỉnh, giảm 5 triệu còn 4 triệu, kiểm tra HTTP 409 cho đơn bị ảnh hưởng, đơn khác vẫn tạo được QR, khôi phục và cấp QR theo giá mới.                                      |
| 16       | `booking-payment-http` gửi lặp webhook QR cũ trước và sau xác nhận, thấy một giao dịch đối soát và đơn chưa thu, chưa hoàn.                                                                                         |
| 17       | `payment-revision` nhận 1, 3, khởi động lại, nhận 2 chứa hạn rồi áp dụng 2 và 3 theo thứ tự. Lặp 1 trả kết quả gốc.                                                                                                 |
| 18       | `customer-booking-cancel-http` kiểm tra yêu cầu hủy, rút yêu cầu và hủy đơn. `booking-payment-http` kiểm tra hết hạn giữ chỗ và điều chỉnh sau hoàn tiền.                                                           |
| 19       | `customer-booking-cancel-http` ngắt kết nối Kafka riêng khi trả kết quả, mất xác nhận của broker rồi mở lại consumer. `wait-for-signal` kiểm tra tín hiệu bù trùng, sai bước, sai chiều sau khi mở lại kho dữ liệu. |
| 20       | `booking-payment-http` mô phỏng hết lượt trong Outbox, kiểm tra từ chối khi thiếu quyền, thử lại hợp lệ, từ chối thao tác lặp và hết cảnh báo khi phục hồi.                                                         |

Các kiểm tra trên không thay thế kiểm thử trình duyệt, kiểm tra người nhận thông báo thật, chuyển đổi dữ liệu sản xuất hoặc diễn tập dừng cả cụm Kafka.
