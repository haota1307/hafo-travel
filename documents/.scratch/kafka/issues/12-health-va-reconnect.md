# 12: Phục hồi kết nối và Health Check

**What to build:** Khi broker gián đoạn, bên gọi biết chức năng nào còn dùng được và consumer tự tiếp tục khi broker trở lại. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 03

**Status:** resolved

- [x] `KafkaHealthService.check()` phân biệt `disabled`, `healthy`, `degraded`, `unhealthy` theo chức năng thực sự bật. Không coi chiều bị tắt chủ động là lỗi.
- [x] Dừng broker thử nghiệm. Khi Kafka là tùy chọn, chức năng độc lập vẫn chạy, lệnh gửi trả lỗi và health phản ánh gián đoạn. Khi Kafka bắt buộc, ứng dụng không báo sẵn sàng nếu chưa kết nối được.
- [x] Khởi động broker lại, xác minh gửi nhận phục hồi mà không cần khởi động lại ứng dụng. Thiếu topic thì báo lỗi và chờ khởi tạo, không tự tạo topic.
- [x] Kiểm thử phân biệt sự cố tạm thời với cấu hình sai. Không thêm HTTP endpoint vào ứng dụng hiện tại.
