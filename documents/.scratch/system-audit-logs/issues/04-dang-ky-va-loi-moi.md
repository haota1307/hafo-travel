# 04: Đăng ký và lời mời

**What to build:** Nhân viên hỗ trợ biết khách mới yêu cầu đăng ký hay đã có tài khoản, đồng thời phân biệt được từng lần mời nhân viên và khách hàng. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 01, 02

**Status:** resolved

- [x] Gửi đăng ký qua BFF chỉ tạo mục Yêu cầu đăng ký khi đã lưu yêu cầu gửi thư. Dùng mã yêu cầu thay cho email. Không tạo mục nếu biểu mẫu được tiếp nhận nhưng không lưu thay đổi.
- [x] Xác minh thành công và tạo tài khoản sinh một mục Xác minh và tạo tài khoản. Dùng lại liên kết, xác minh thất bại hoặc hoàn tác không sinh thêm mục.
- [x] Mời lần đầu chỉ có một mục tạo tài khoản ghi rõ hình thức mời. Gửi lại hợp lệ và chấp nhận thành công là các thao tác riêng. Không nhầm với lần tự thử gửi thư.
- [x] Đối chiếu tác nhân, mã đối tượng và trình tự trên dashboard VI/EN cho cả tài khoản nội bộ lẫn khách hàng. Sự kiện không chứa email, liên kết mời, token hoặc mật khẩu.
