# 02: Bảo toàn contract sự kiện và lệnh

**What to build:** Bên gửi tiếp tục phát Sự kiện nghiệp vụ và gửi Lệnh nghiệp vụ qua API cũ. Các nhóm nhận xử lý được cả dữ liệu còn lưu và thông điệp từ producer được chọn. [Spec Kafka Producer](../../../specs/kafka-producer.md)

**Blocked by:** 01

**Status:** resolved

- [x] Với `forRoot()` và `forRootAsync()`, dùng lại `publish()`, `sendCommand()`, `@KafkaEvent()`, `@KafkaCommand()` và `KafkaMessageContext`. Hai group độc lập cùng nhận sự kiện. Lệnh chỉ đến group chịu trách nhiệm. Handler trùng topic và group bị từ chối khi khởi động.
- [x] Payload sai kiểu bị từ chối khi biên dịch. Key thiếu, loại topic, phiên bản hoặc DTO sai bị chặn ở bước kiểm tra tương ứng. Trường bổ sung tương thích vẫn được chấp nhận.
- [x] Đọc thông điệp cũ và mới bằng consumer hiện có. Giữ tên topic, envelope JSON, `source`, `clientId`, `groupId`, key, `messageId`, `processId` và các mã liên kết khi có. Không thêm hậu tố mặc định của NestJS.
- [x] Trên cùng topic với số partition không đổi, các cập nhật cùng key tiếp tục vào cùng partition theo thứ tự. Khi khởi động lại cùng group, consumer đọc tiếp từ offset đã commit.
- [x] Giữ producer idempotent, `acks: -1` và tắt tự tạo topic. Cả hai API chỉ báo thành công sau xác nhận của broker. Khi thiếu topic hoặc mất xác nhận, worker nhận lỗi và có thể gửi lại cùng định danh.
