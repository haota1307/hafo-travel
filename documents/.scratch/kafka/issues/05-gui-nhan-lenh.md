# 05: Gửi và tiếp nhận Command

**What to build:** Service gửi lệnh nghiệp vụ cho nhóm chịu trách nhiệm và nhận kết quả nghiệp vụ qua sự kiện riêng khi cần. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 04

**Status:** resolved

- [x] `sendCommand()` kiểm tra key và DTO theo topic lệnh. `@KafkaCommand()` nhận đúng payload và metadata trên Kafka thật.
- [x] Phân biệt topic lệnh và sự kiện ở API gửi lẫn đăng ký handler. Kiểm tra trường hợp dùng sai loại và sai payload.
- [x] Mỗi loại lệnh chỉ định một group nghiệp vụ chịu trách nhiệm. Kiểm chứng lệnh không được phân phối như sự kiện tới nhiều group nghiệp vụ.
- [x] Bên gọi nhận xác nhận gửi từ broker mà không phải đợi handler hoàn tất. Ví dụ cho thấy xác nhận gửi chưa phải kết quả nghiệp vụ.
