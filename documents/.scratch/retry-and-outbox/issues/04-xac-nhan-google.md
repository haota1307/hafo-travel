# 04: Xác nhận email đăng nhập Google

**What to build:** Người cần xác nhận email khi đăng nhập Google vẫn nhận được hướng dẫn và hoàn tất đăng nhập đúng tài khoản sau khi dịch vụ gửi thư phục hồi. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [02. Xác thực đăng ký qua Email Outbox](02-xac-thuc-dang-ky.md)

**Status:** resolved

- [x] Nhánh cần xác nhận email lưu yêu cầu gửi nền và tiếp tục hiển thị hướng dẫn xác nhận trên giao diện. Giữ nguyên điều kiện xác nhận và luồng đăng nhập Google đã đủ điều kiện.
- [x] Áp dụng chính sách gửi và gửi lại của 02. Trước mỗi lần gửi, bỏ qua thư bị thay thế, liên kết hết hạn và thư liên quan đến tài khoản đã khóa hoặc xóa.
- [x] Chỉ chấp nhận liên kết mới nhất còn hạn, đúng tài khoản Google và email cần xác nhận. Thử lại tác vụ gửi thư không tự chạy lại thao tác đăng nhập hoặc cấp thêm phiên.
- [x] Kiểm thử qua HTTP và giao diện khi dịch vụ thư tạm dừng rồi phục hồi. Đối chiếu tài khoản đúng, tài khoản khác, liên kết cũ, liên kết hết hạn và trường hợp không cần xác nhận email.
