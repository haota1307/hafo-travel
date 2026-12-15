# 04: Chuẩn hóa Message Contract

**What to build:** Người gửi chọn đúng payload theo topic, người nhận đọc được metadata và truy vết luồng xử lý qua HTTP, gRPC và Kafka. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 02

**Status:** resolved

- [x] Kiểm tra kiểu theo topic khi biên dịch. DTO và `class-validator` chặn payload sai trước khi gửi. Thông điệp JSON lỗi, envelope hoặc payload sai khi nhận không đi vào handler nghiệp vụ.
- [x] Envelope có `messageId`, `type`, `version`, `source`, `timestamp`, `processId`, `payload` và hỗ trợ `correlationId`, `causationId`. Giữ ID được cung cấp, kể cả ID từ Outbox. Chỉ sinh `processId` cho luồng mới.
- [x] Topic theo mẫu `<domain>.<event|command>.<action>.v<version>`, viết thường, không có tên môi trường hay thương hiệu. Từ chối phiên bản lệch topic, chấp nhận trường bổ sung tương thích và kiểm thử hai phiên bản cùng tồn tại.
- [x] Handler chỉ nhận payload hoặc nhận thêm `KafkaMessageContext` với metadata, topic, partition, offset và key. Kiểm chứng mã xử lý truyền tiếp từ ngữ cảnh yêu cầu trên Kafka thật.
