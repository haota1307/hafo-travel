# 07: Dọn dữ liệu email

**What to build:** Người vận hành tra cứu được các lần gửi lỗi trong thời hạn đã duyệt. Quản trị viên vẫn thấy trạng thái lời mời mới nhất khi dữ liệu gửi thư đã được dọn. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [05. Mời kích hoạt tài khoản](05-moi-kich-hoat-tai-khoan.md)

**Status:** resolved

- [x] Áp dụng cùng chính sách cho mọi loại thư trong Email Outbox. Khi dọn dữ liệu, kiểm chứng token và liên kết đã được loại bỏ ngay khi không còn cần cho việc gửi. Liên kết đã gửi vẫn hoạt động đến khi hết hiệu lực theo nghiệp vụ.
- [x] Dọn thư đã gửi, đã hủy hoặc dừng vì liên kết hết hạn sau 7 ngày. Dọn thư gửi thất bại sau 30 ngày, bao gồm thư chưa bắt đầu gửi sau hơn 15 phút. Không dọn thư đang xử lý hợp lệ.
- [x] Trạng thái lời mời mới nhất vẫn hiển thị cho tài khoản chưa kích hoạt sau khi dọn. Người có quyền vẫn gửi lại được khi đủ điều kiện. Không xóa lịch sử đã nhận ở Audit.
- [x] Kiểm thử tích hợp trước và sau mốc 7 ngày và 30 ngày với đồng hồ kiểm thử. Đọc lại danh sách qua BFF và kiểm chứng trạng thái sau khi dọn, kể cả trường hợp thư cũ đã có thư mới thay thế.
