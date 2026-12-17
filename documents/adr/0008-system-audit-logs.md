# Chuyển sự kiện nhật ký qua Kafka

Mỗi service lưu sự kiện nhật ký cùng giao dịch với thay đổi nghiệp vụ để có thể hoàn tác cả hai hoặc gửi lại khi Kafka gián đoạn. Sau chuyển đổi, các service chỉ gửi nhật ký qua [Kafka](0006-kafka-messaging.md), kể cả sự kiện còn chờ từ Identity, để tránh hai đường ghi có cách xác nhận khác nhau. Đổi lại, khi Kafka tắt hoặc mất kết nối, người xem phải chờ đồng bộ mới thấy thay đổi trên dashboard.

Service nguồn chỉ xóa mục chờ sau khi Audit xác nhận qua Kafka rằng đã lưu đúng sự kiện. Nếu chỉ đợi broker tiếp nhận, thời gian Audit ngừng hoạt động có thể vượt thời hạn lưu thông điệp. Đổi lại, mỗi bên gửi phải xử lý cả xác nhận và gửi lại khi thiếu xác nhận. Audit nhận lại cùng sự kiện chỉ lưu một mục và phát lại xác nhận.

BFF tiếp tục truy vấn Audit qua gRPC để trả lịch sử đã lưu.
