# 01: Khởi tạo môi trường Kafka local

**What to build:** Lập trình viên bật Kafka khi cần, xem topic trong Kafbat UI và khởi tạo lại môi trường mà vẫn giữ dữ liệu. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Không bật profile `kafka` thì các provider hiện tại chạy như cũ. Khi bật, một broker Apache Kafka dùng KRaft trên mạng `backend-nw` phục vụ máy phát triển ở cổng 9092 và Kafbat UI ở cổng 8080.
- [x] Kafka Init và `npm run kafka:init` dùng chung danh sách topic. Tạo đủ topic chính, DLT và replay theo group, chỉ bổ sung topic thiếu và báo sai lệch mà không sửa hoặc xóa topic đã có.
- [x] Kiểm tra mặc định local gồm 3 partition, 1 replica, tối thiểu 1 replica đồng bộ, chính sách `delete`, lưu sự kiện và lệnh 7 ngày, DLT 30 ngày. Thử ghi đè cấu hình cho một topic riêng.
- [x] README hướng dẫn bật, kiểm tra và dừng môi trường. Gửi một thông điệp thử, khởi động lại broker với vùng lưu riêng và chạy lại khởi tạo. Đọc được dữ liệu cũ và không phát sinh topic trùng.
