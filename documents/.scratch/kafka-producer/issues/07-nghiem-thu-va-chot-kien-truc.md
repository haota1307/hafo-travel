# 07: Nghiệm thu toàn luồng và chốt kiến trúc

**What to build:** Người bảo trì xác định được cách gửi đáp ứng các yêu cầu vận hành và lý do chọn phương án đó. Một service dùng phiên bản mới vẫn trao đổi được với các service chưa nâng cấp. [Spec Kafka Producer](../../../specs/kafka-producer.md)

**Blocked by:** 04, 05, 06

**Status:** resolved

- [x] Đối chiếu đủ 12 tiêu chí nghiệm thu của spec với kết quả từ các ticket trước. Ghi rõ phiên bản, tình huống đã kiểm chứng và giới hạn còn lại. Chỉ kiểm tra bổ sung các khoảng trống hoặc luồng bị ảnh hưởng khi tích hợp.
- [x] Kiểm chứng nâng cấp với thông điệp và mục chờ có sẵn. Consumer cũ đọc được sự kiện và lệnh từ producer được chọn, tiếp tục đúng offset sau khi khởi động lại và không tạo thêm kết quả nghiệp vụ khi giao lại.
- [x] Đối chiếu hai trường hợp mất xác nhận trên cùng phương án producer. Payment hoàn tất mục phát sự kiện khi broker xác nhận, còn nguồn nhật ký tiếp tục giữ mục cho đến khi Audit trả `stored` hợp lệ. Kết quả chỉ từ `main` chưa đủ để xác nhận luồng Audit.
- [x] Đánh giá lại lợi ích bảo trì sau khi tính cả health, reconnect, cấu hình và vòng đời producer cho DLT và Replay. Chỉ chọn `ClientKafka` khi giảm được trách nhiệm tự quản lý và giữ đủ bảo đảm giao nhận. Nếu phải đổi phương án, kiểm chứng lại các hành vi bị ảnh hưởng.
- [x] Cập nhật tài liệu kiến trúc và hướng dẫn sử dụng theo lựa chọn thực tế, nêu rõ phạm vi của ADR 0006 và ADR 0009. Giữ nguyên bootstrap gRPC, API ứng dụng và cấu hình nhận Replay hiện có của Audit.

## Đối chiếu theo thứ tự tiêu chí trong spec

Trên Kafka 4.1.2, nhánh `feat/kafka-producer` từ `main` (`4d52930`) đạt 66/66 ca trong 13 bộ kiểm thử thư viện, gồm Saga với PostgreSQL, và 3/3 ca Payment Outbox. Luồng Audit đạt 31/31 ca trên bản xuất riêng từ `8208478` chỉ thay `kafka-connection.ts` của thư viện, có bật `AUDIT_TEST_RETENTION=true` cho Identity.

| Tiêu chí | Kết quả                                                                                                                                                                                                                                                                                             | Ticket         |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 1        | [ADR 0009](../../../adr/0009-kafka-transport-boundary.md) giữ KafkaJS 2.2.4. NestJS 12.4.2 chưa giảm trách nhiệm quản lý kết nối, DLT và Replay.                                                                                                                                                    | 01, 07         |
| 2        | Hai cách đăng ký và ba chế độ hoạt động giữ nguyên API. Chỉ gửi không cần group hay topic phản hồi. Tắt Kafka không mở kết nối.                                                                                                                                                                     | 01, 02, 03     |
| 3–4      | Đúng group, key, partition, metadata và validation hai đầu. Cùng group đọc cả sự kiện và lệnh ở offset 0 (cũ → cũ), 1 (mới → cũ), 2 (cũ → mới) sau từng lần khởi động lại. Offset đã commit lần lượt là 1, 2, 3 trên mỗi topic.                                                                     | 02, 04, 07     |
| 5        | Cả hai API trả lỗi khi mất xác nhận. Topic thiếu không được tạo tự động.                                                                                                                                                                                                                            | 01, 02, 05     |
| 6        | gRPC độc lập vẫn phục vụ khi Kafka tùy chọn gián đoạn. Kafka bắt buộc chặn khởi động khi mất kết nối. Producer nhàn rỗi chỉ báo phục hồi sau kiểm tra chủ động, kể cả khi socket cũ còn mở.                                                                                                         | 03             |
| 7–8      | Sau bốn lượt thử, partition khác vẫn tiến. Khi dừng partition hoặc ghi DLT thất bại, offset được giữ lại. Chế độ chỉ nhận ghi được DLT. Replay giữ ID, key, mã xử lý, lịch sử và chỉ tới group đích.                                                                                                | 04             |
| 9        | Payment hoàn tác khi ghi Outbox lỗi. gRPC tra cứu được giao dịch sau khởi động lại. Worker gửi lại mục đã lưu với cùng ID và chỉ xóa sau xác nhận của broker.                                                                                                                                       | 05             |
| 10–11    | Bốn nguồn hoàn tác khi ghi Outbox lỗi và giữ mục sau xác nhận broker. Chỉ `stored` hợp lệ mới xóa mục. Identity phục hồi sau mất xác nhận hoặc hết hạn lưu, BFF và gRPC trả một mục đúng thời điểm. Receipt sai bị bỏ qua. `invalid` và `conflict` giữ bản lỗi, sự kiện hợp lệ tiếp tục được xử lý. | 06             |
| 12       | Quá hạn dừng có tín hiệu hủy, thông điệp chưa hoàn tất được giao lại. Payment không tạo thêm giao dịch. Log giữ dấu vết xử lý và che dữ liệu nhạy cảm.                                                                                                                                              | 03, 04, 05, 06 |

Ca chạy hai phiên bản dùng hai bản thư viện trong các ứng dụng NestJS thử nghiệm riêng trên cùng broker. Hai ca Identity chạy lại trong bản xuất tạm đã kiểm tra thêm receipt trùng hoặc sai key, `processId`, `causationId`, `eventId`. Group quan sát riêng nhận đủ 11 lần gửi, kể cả sau cảnh báo lần thứ 10. Các kiểm tra bổ sung này chỉ chạy tạm. Broker dùng kết nối không mã hóa nên chưa kiểm chứng bắt tay TLS.
