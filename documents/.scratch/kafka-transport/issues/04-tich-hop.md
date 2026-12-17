# 04: Nghiệm thu giao nhận giữa phiên bản và các Outbox

**What to build:** Xác nhận cả hai chiều gửi và nhận qua NestJS cùng các luồng Payment Outbox và Audit Outbox. [Spec](../../../specs/kafka-transport.md)

**Blocked by:** 01, 02, 03

**Status:** resolved

**Type:** enhancement

- [x] Chạy lại Kafka và Saga, Payment, Audit trên Kafka, PostgreSQL và MongoDB thật. Kiểm tra mất ACK, mất Receipt, hết hạn và khởi động lại.
- [x] Trao đổi lệnh và sự kiện hai chiều với bản cũ và giữ offset. Kiểm tra gRPC độc lập, phục hồi khi Kafka gián đoạn.
- [x] Rà soát đường gửi nhận, formatter, lint, typecheck, build, tài liệu và kết quả review. Ghi rõ phạm vi đã xác minh.

## Kết quả trên Kafka 4.1.2

Sau khi tích hợp [các controller Audit](03-audit-controller.md) trên nền `main` tại `54e915b`, cả 114 ca được chọn đều đạt trên cùng bản mã nguồn. NestJS Microservices 12.4.2 dùng KafkaJS 2.2.4 làm driver. Chạy Jest tuần tự trong từng bộ với Node 26 và `--experimental-vm-modules`. Dùng PostgreSQL và MongoDB thật với dữ liệu thử nghiệm riêng.

| Phạm vi                | Kết quả         | Đối chiếu                                                                                                                  |
| ---------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Kafka và Saga          | 70/70, 14 suite | 66 ca cũ và 4 ca mới về controller, mất ACK với socket mở, mất kết nối trong handler và LATEST sau khi hết hạn             |
| Payment Outbox         | 3/3             | Rollback, mất ACK, restart và chống trùng                                                                                  |
| System Audit Logs      | 37/37           | 25 ca BFF về MongoDB, Media và Inquiry cùng 6 ca Payment như mốc trước, thêm 6 ca lịch sử. Bật `AUDIT_TEST_RETENTION=true` |
| Payment trên bản Audit | 4/4 được chọn   | Các ca `payment-sync` về ghi nhận một biên nhận và kết quả xung đột đến muộn. Không chạy 13 ca ngoài phạm vi               |
| Kiểm tra tĩnh và build | Đạt             | Prettier, ESLint, 9 cấu hình TypeScript noEmit. Nx chạy 7/7 tác vụ không dùng cache cho 5 service và các phụ thuộc         |

### Thử nghiệm bổ sung ngoài Jest

- Thay phiên ứng dụng NestJS dùng thư viện gốc `4d52930` và thư viện mới trên cùng group. Với từng topic event và command có ba partition, cũ → cũ, mới → cũ, cũ → mới và mới → mới đọc offset 0, 1, 2, 3 và commit 1, 2, 3, 4. Cùng key dạng JSON vào cùng partition. Đối chiếu DTO, type, version, source và các ID của envelope.
- Với Kafka tùy chọn ở chế độ BOTH và listener gRPC có GrpcLoggingInterceptor, gọi RPC thành công khi broker chưa khởi động và khi dừng broker. Sau cả hai lần bật broker, cùng tiến trình gửi nhận và commit tiếp. Đã thử lại với broker trống sau khi phân loại lỗi chưa tìm thấy coordinator là tạm thời.
- Trên hai broker với hai replica, partition 1 xử lý trong khi handler partition 0 chờ. Dừng broker 2, xác nhận hai leader chuyển từ [1, 2] sang [1, 1]. Khi handler báo lỗi tạm thời, partition 0 nhận các offset 0, 0, 1 theo thứ tự. Offset commit cuối của hai partition là 2 và 1.
- Qua TLS và SASL PLAIN, gửi nhận thành công trên broker riêng. Cả hai vai trò từ chối mật khẩu sai và CA không tin cậy. Chưa thử bắt tay SCRAM trên broker thật.

### Review và giới hạn

Đã sửa ba vấn đề về giao nhận. Khi nhận STOP, thư viện hủy timer trước DISCONNECT. Nếu group phân công lại mà vẫn giữ partition, lần xử lý cũ đưa vị trí đọc về bản ghi chưa hoàn tất. LATEST đối chiếu offset với khoảng còn lưu. Đã sửa tài liệu, trình bày, trùng lặp mô phỏng mạng, tham số vai trò và nhóm dữ liệu vị trí.

Đường gửi nhận trực tiếp chỉ còn trong công cụ Replay thủ công. KafkaJS cũng phục vụ Admin, Kafka Init và điều khiển consumer của NestJS. ServerKafka mở thêm producer mặc định mỗi group dù ứng dụng chỉ xử lý sự kiện một chiều. Khi nâng NestJS, kiểm tra lại điểm mở rộng bindEvents và parser giữ byte gốc. Các thử nghiệm ngoài Jest dùng môi trường tạm, không bao phủ mọi tình huống lỗi mạng hoặc cụm sản xuất.
