# 03: Phục hồi khi gián đoạn

**What to build:** Người vận hành thấy các mục còn thiếu được gửi bù đúng một lần sau gián đoạn, nhận cảnh báo và có thể kiểm tra riêng từng lỗi vĩnh viễn. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 02

**Status:** resolved

- [x] Dùng luồng thay đổi tài khoản hoặc vai trò với Kafka thật. Mô phỏng riêng mất xác nhận của broker, mất xác nhận của Audit sau khi lưu và khởi động lại nguồn. BFF chỉ trả một mục đúng thời điểm và mã ban đầu trong mỗi tình huống.
- [x] Dừng Audit và nguồn sau khi broker nhận sự kiện, để thông điệp hết hạn trên topic thử rồi phục hồi. Nguồn còn mục chờ, gửi lại cùng mã và chỉ xóa sau xác nhận hợp lệ.
- [x] Khi lỗi tạm thời hoặc thiếu xác nhận, thời gian chờ tăng dần đến 60 giây kèm độ lệch ngẫu nhiên. Sau 10 lần thất bại liên tiếp có cảnh báo và vẫn thử tiếp. Phản hồi sai mã hoặc sai nguồn không làm mất mục.
- [x] Khi Audit từ chối dữ liệu sai hoặc cùng mã khác nội dung, nguồn nhận lý do qua Kafka, dừng tự gửi, giữ bản lỗi và cảnh báo. Mục gốc không bị ghi đè, mục hợp lệ kế tiếp vẫn thấy trên dashboard.
- [x] Kiểm chứng cảnh báo không chứa dữ liệu nhạy cảm. Nêu cách nhận biết mục đang chờ, mục bị từ chối và kết quả sau phục hồi.
