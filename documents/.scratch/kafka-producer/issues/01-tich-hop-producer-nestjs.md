# 01: Đánh giá và tích hợp producer NestJS

**What to build:** Ứng dụng gửi được một sự kiện qua API hiện có và biết broker đã xác nhận hay chưa. Người bảo trì có căn cứ chọn cách gửi đơn giản hơn theo ADR 0009. [Spec Kafka Producer](../../../specs/kafka-producer.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Qua `KafkaModule` và `KafkaService.publish()`, gửi một sự kiện có key tới Kafka thật. Consumer KafkaJS hiện có nhận được sự kiện đúng nội dung. Dùng cùng kịch bản để đối chiếu producer hiện tại với phương án NestJS.
- [x] Phương án NestJS dùng `ClientsModule.registerAsync()`, `Transport.KAFKA` và `producerOnlyMode` qua API công khai. Gửi một chiều bằng `emit()`, chờ broker xác nhận và chuyển lỗi về bên gọi khi gửi thất bại.
- [x] Ứng dụng chỉ gửi không cần group, không tạo consumer phụ hoặc topic phản hồi. Giữ nguyên cách khởi động gRPC và cách đăng ký handler trong provider.
- [x] Đối chiếu trách nhiệm đăng ký client, quản lý kết nối, gửi và đóng producer. Ghi rõ phần NestJS đảm nhận, phần còn lại và chi phí tích hợp phát sinh.
- [x] Chọn một cách gửi nghiệp vụ cho các ticket tiếp theo. Nếu không chứng minh được phần hạ tầng giảm đi, giữ KafkaJS và ghi rõ lý do. Không buộc ứng dụng duy trì hai đường gửi.
