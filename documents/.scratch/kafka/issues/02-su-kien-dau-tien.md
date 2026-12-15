# 02: Gửi và nhận sự kiện đầu tiên

**What to build:** Ứng dụng NestJS thử nghiệm phát một sự kiện và nhận lại qua handler đã đăng ký trên Kafka thật. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 01

**Status:** resolved

- [x] Đăng ký `KafkaModule.forRoot()` toàn cục một lần. Module nghiệp vụ inject được `KafkaService` từ `@common/kafka` mà không cần thay đổi bootstrap gRPC.
- [x] Dùng KafkaJS trực tiếp. Producer bật idempotency, yêu cầu `acks: -1` và tắt tự tạo topic. Gửi đến topic thiếu không tạo topic hoặc trả thành công giả.
- [x] Khi ứng dụng khởi động, `DiscoveryService` tìm provider có `@KafkaEvent()`. Gọi `publish()` với key và payload thì handler nhận đúng dữ liệu. Đóng ứng dụng giải phóng kết nối.
- [x] Tạo bộ kiểm thử NestJS dùng lại qua API công khai, dùng Kafka thật với topic và group riêng. Không khởi động Kafka trong các app hiện tại.
