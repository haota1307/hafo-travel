# Dùng NestJS Kafka Transport cho giao nhận nghiệp vụ

Quyết định này thay thế lựa chọn tích hợp trong [ADR 0006](0006-kafka-messaging.md) và [ADR 0009](0009-kafka-transport-boundary.md). Dự án chọn ClientKafka và ServerKafka để NestJS quản lý giao nhận một chiều và đăng ký handler, cùng mô hình microservice với gRPC. Dự án chấp nhận phần tích hợp bổ sung để bảo toàn tiến độ từng partition và khả năng phục hồi.

## Phương án đã cân nhắc

Dùng KafkaJS trực tiếp cho phép kiểm soát từng batch nhưng đòi hỏi ứng dụng tự vận hành hai đường tích hợp khác nhau cho gRPC và Kafka. Chuyển riêng producer vẫn để lại toàn bộ cơ chế nhận cũ. Cả hai phương án đều không đáp ứng mục tiêu chuẩn hóa lần này.

## Hệ quả

Mỗi group có ServerKafka riêng. Tách vòng đời kết nối Kafka khỏi listener gRPC để lỗi broker tùy chọn không làm ngừng RPC. Tắt tự động commit và giữ cả vị trí đọc trong bộ nhớ khi tạm dừng. Việc kiểm tra phục hồi cần một yêu cầu thực tế tới broker vì ClientKafka có thể dùng lại kết quả kết nối trước đó.

KafkaJS vẫn là driver và cung cấp Admin, Kafka Init, Replay thủ công và quyền điều khiển consumer. Giữ các bảo đảm trong ADR 0006. Payment hoàn tất Outbox sau xác nhận của broker. Với [nhật ký hệ thống](0008-system-audit-logs.md), nguồn chỉ xóa mục chờ khi Audit xác nhận đã lưu đúng sự kiện.
