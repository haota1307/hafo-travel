# 06: Kết quả email tài khoản

**What to build:** Nhân viên hỗ trợ biết kết quả cuối cùng của yêu cầu gửi email xác minh đăng ký, xác nhận Google và lời mời mà không thấy nội dung thư. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 01, 02

**Status:** resolved

- [x] Identity ghi kết quả khi lưu trạng thái cuối cùng. Notification không tạo bản ghi thứ hai. Đã gửi nghĩa là nhà cung cấp đã tiếp nhận thư.
- [x] Mô phỏng nhà cung cấp tạm lỗi rồi tiếp nhận, kết quả chỉ có một mục Đã gửi. Hết lượt thử chỉ có một mục Gửi thất bại. Không ghi trạng thái chờ, lần thử trung gian hay thư bị hủy.
- [x] Gửi lại chủ động có mã yêu cầu mới. Các lần thử tự động giữ cùng mã. Kết quả của yêu cầu trước không bị gán cho yêu cầu sau.
- [x] Kiểm tra qua BFF và dashboard VI/EN với các loại thư trên. Không tạo kết quả cho thư khôi phục mật khẩu. Dữ liệu nhật ký không chứa địa chỉ email của người nhận, nội dung thư, liên kết hoặc token.
