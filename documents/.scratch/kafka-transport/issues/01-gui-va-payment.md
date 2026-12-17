# 01: Gửi sự kiện, lệnh, DLT và phục hồi Payment

**What to build:** Payment và các bên gửi biết kết quả tiếp nhận từ broker, kể cả khi khởi động ngoại tuyến. [Spec](../../../specs/kafka-transport.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

**Type:** enhancement

- [x] ClientKafka qua ClientsModule.registerAsync, gửi một chiều chờ acks -1, idempotent, không tạo topic, tương thích phiên bản cũ và giữ DLT khi chỉ nhận.
- [x] Cả hai cách đăng ký dùng chung cấu hình, giữ health, TLS, SASL, không báo phục hồi giả và đóng an toàn.
- [x] Payment Outbox hoàn tác, tồn tại qua restart và gửi lại cùng ID khi mất ACK mà không tạo thêm giao dịch.

## Nghiệm thu

Đã xác minh `ClientKafka.emit()` cho sự kiện, lệnh và DLT, gồm DLT trong chế độ chỉ nhận. Payment Outbox đạt 3/3 trên PostgreSQL và Kafka thật. Mất ACK sau ghi khiến hai bản ghi có cùng messageId ở hai offset khác nhau và chỉ một giao dịch. Health không báo phục hồi khi socket kiểm tra cũ còn mở mà kết nối mới bị từ chối. Xem [kết quả tích hợp](04-tich-hop.md).
