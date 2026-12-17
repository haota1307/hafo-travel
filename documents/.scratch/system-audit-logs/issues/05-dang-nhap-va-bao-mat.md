# 05: Đăng nhập và bảo mật tài khoản

**What to build:** Người có quyền biết khi nào tài khoản được tạo hoặc liên kết qua Google, bắt đầu hay kết thúc phiên và đặt lại mật khẩu thành công. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 01, 02

**Status:** resolved

- [x] Thử đăng nhập bằng mật khẩu, làm mới phiên và đăng xuất hai lần. Chỉ một mục đăng nhập và một mục đăng xuất khi phiên thực sự được xóa. Đăng nhập bị từ chối không có mục.
- [x] Lần đầu tạo hoặc liên kết tài khoản qua Google ghi đúng thay đổi. Lần sau dùng liên kết cũ không lặp lại sự kiện tạo hoặc liên kết. Chỉ ghi đăng nhập khi phiên đã được tạo.
- [x] Yêu cầu quên mật khẩu và xác nhận không hợp lệ không tạo mục. Đặt lại mật khẩu thành công ghi một lần, không lộ mật khẩu, liên kết, mã xác nhận, thông tin phiên hoặc thông tin xác thực Google.
- [x] Kiểm tra qua BFF và chi tiết VI/EN với đúng loại tác nhân. Khi thao tác ghi phiên hoặc đổi mật khẩu bị hoàn tác, nhật ký không báo thành công.
