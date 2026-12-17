# Giao nhận một chiều bằng NestJS Kafka Transport

**Status:** resolved

## Mục tiêu và phạm vi

KafkaJS trực tiếp buộc nhóm phát triển tự quản lý việc gửi và nhận trong khi gRPC đã dùng NestJS Microservices. Áp dụng [ADR 0010](../adr/0010-nestjs-kafka-transport.md) cho cả hai chiều. Đây là điều kiện nghiệm thu bắt buộc, thay thế lựa chọn trong đợt Kafka Producer.

### Câu chuyện người dùng

1. Là người gửi, tôi muốn biết broker đã nhận sự kiện để hoàn tất Payment Outbox đúng lúc.
2. Là chủ sở hữu lệnh, tôi muốn chỉ group của mình thực hiện lệnh để tránh xử lý trùng.
3. Là bên nhận, tôi muốn đọc được thông điệp đã lưu để nâng cấp từng ứng dụng.
4. Là người vận hành, tôi muốn các partition độc lập tiếp tục chạy khi một thông điệp phải thử lại.
5. Là người xử lý sự cố, tôi muốn phát lại riêng cho group bị lỗi để tránh lặp tác vụ đã thành công.
6. Là nhân viên đối soát, tôi muốn tra cứu khoản đã thu qua gRPC khi Kafka ngừng hoạt động.
7. Là người xem nhật ký, tôi muốn thấy một mục đúng thời điểm ban đầu sau khi Audit phục hồi.
8. Là bên gửi nhật ký, tôi muốn xác nhận lệch nội dung bị bỏ qua để tránh xóa nhầm mục chờ.
9. Là người triển khai, tôi muốn ứng dụng tiếp tục từ offset hợp lệ khi đổi instance hoặc khởi động lại.
10. Là người vận hành, tôi muốn health phản ánh khả năng kết nối thật ngay cả khi không phát sinh sự kiện.
11. Là người điều tra, tôi muốn lần theo mã xử lý mà vẫn bảo vệ nội dung thông điệp.
12. Là người bảo trì, tôi muốn NestJS đăng ký controller và quản lý kết nối để dùng chung quy ước với gRPC.

## Hành vi mong muốn

Giữ [bảo đảm Kafka](kafka.md) và toàn bộ yêu cầu giao nhận, phục hồi và chống trùng của [Kafka Producer](kafka-producer.md). Giữ kiểm tra health chủ động sau lỗi, cả khi socket cũ còn mở. Khi Kafka tắt không mở kết nối. Kafka bắt buộc lỗi lúc khởi động phải báo lỗi. Kafka tùy chọn cho phép tiếp tục phục vụ gRPC và tự phục hồi. Giữ phân loại lỗi, TLS, SASL, giới hạn retry và log an toàn.

Payment lưu thay đổi và mục chờ cùng giao dịch, gửi lại cùng messageId khi mất xác nhận. Identity, Booking, Media và Payment giữ Audit Outbox sau khi broker nhận Submission. Chỉ xóa sau Receipt stored khớp bên phát Audit, nguồn, eventId, processId, causationId, key và digest. Bỏ qua xác nhận lệch hoặc trùng. Giữ bản lỗi invalid và conflict, tiếp tục mục hợp lệ. Khi thiếu xác nhận, tăng thời gian chờ có jitter đến 60 giây, cảnh báo lần thứ mười và tiếp tục gửi kể cả sau thời hạn lưu Kafka. Audit chống trùng và xác nhận lại.

## Quyết định triển khai

- Dùng ClientsModule.registerAsync, Transport.KAFKA, ClientKafka.emit cho sự kiện, lệnh và DLT. Chờ broker xác nhận, idempotent, acks -1, tắt tự tạo topic và đăng ký phản hồi. Hỗ trợ PRODUCER, CONSUMER và BOTH.
- Dùng ServerKafka và controller NestJS theo group với EventPattern, Payload và Ctx. Tách khỏi interceptor metadata gRPC. Thư viện chịu trách nhiệm validation, chính sách lỗi và tiến độ, nghiệp vụ nhận DTO và KafkaMessageContext. Chặn handler trùng và lệnh sai group.
- Tắt auto commit. Khi thử lại, giữ đúng offset trong bộ nhớ và trên broker, tăng khoảng chờ theo cấp số nhân có jitter, mặc định bốn lượt. Giữ heartbeat, cho partition khác chạy. Chỉ commit sau thành công hoặc xác nhận DLT của group. Dừng riêng partition khi PAUSE_PARTITION hoặc ghi DLT thất bại. Giữ EARLIEST, LATEST, ưu tiên offset đã commit, xử lý đổi phân công và AbortSignal khi hết hạn dừng.
- Giới hạn KafkaJS trực tiếp ở Admin, Init, Replay thủ công theo partition và offset, điều khiển consumer. Giữ lịch sử và group đích. Không chạy song song đường nghiệp vụ cũ.

## Quyền và contract liên quan

Giữ API typed topic, hai cách đăng ký KafkaModule, publish, sendCommand, decorator typed, DTO ở hai đầu, tên topic và version, key, envelope JSON, messageId, processId, source, correlationId, causationId, clientId và groupId không hậu tố. Giữ quyền hiện tại và truy vấn gRPC. Tích hợp với [System Audit Logs](system-audit-logs.md).

## Kiểm chứng

- Qua API công khai của thư viện và controller NestJS trên Kafka thật, đối chiếu thông điệp, offset, DLT, Replay, health và log. Dùng topic và group riêng. Kiểm tra kiểu khi biên dịch. Các ca này không xác nhận trạng thái giao dịch.
- Qua gRPC Payment và kiểm thử Outbox trên PostgreSQL, đối chiếu kết quả sau rollback, mất ACK và restart. Các ca này không xác nhận Audit đã lưu.
- Qua các nguồn và truy vấn Audit trên PostgreSQL, MongoDB và Kafka thật, phân biệt mất ACK, mất Receipt và hết hạn. Kiểm tra đúng một mục với thời điểm gốc. Không dùng số lần gọi hàm nội bộ làm tiêu chí.

## Tiêu chí nghiệm thu

- [x] [Gửi sự kiện, lệnh, DLT và phục hồi Payment](../.scratch/kafka-transport/issues/01-gui-va-payment.md)
- [x] [Nhận qua ServerKafka và giữ thứ tự partition](../.scratch/kafka-transport/issues/02-nhan-va-offset.md)
- [x] [Đăng ký các bên nhận nhật ký trong NestJS](../.scratch/kafka-transport/issues/03-audit-controller.md)
- [x] [Nghiệm thu giao nhận giữa phiên bản và các Outbox](../.scratch/kafka-transport/issues/04-tich-hop.md)

## Ngoài phạm vi

Không đổi dữ liệu, auth, quyền, schema, proto, chính sách Outbox hoặc Saga. Không thêm Kafka cho BFF, Notification hay AI Agent. Không dùng Kafka RPC.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi nghiệp vụ mở.
