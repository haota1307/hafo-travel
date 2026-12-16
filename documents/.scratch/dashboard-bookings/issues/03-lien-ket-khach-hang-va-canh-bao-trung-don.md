# 03: Liên kết khách hàng và cảnh báo trùng đơn

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên chọn tài khoản hoặc nhập liên hệ riêng và kiểm tra các đơn có khả năng trùng.

**Blocked by:** [01](./01-tao-va-xem-don-dat-tour.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Chọn khách có tài khoản điền sẵn liên hệ. Người có booking.update sửa liên hệ và ghi chú trên đơn còn hiệu lực đến hết ngày đi. Lưu lịch sử và giữ nguyên hồ sơ khách.
- [x] Trùng điện thoại hoặc email với đơn còn hiệu lực cùng chuyến thì hiện mã liên quan trước khi tạo. Khác chuyến hoặc đơn đã hủy không cảnh báo.
- [x] Dừng tại cảnh báo không tạo đơn. Chủ động tiếp tục khi đủ chỗ tạo mã mới, khác với thử lại cùng thao tác. Kiểm tra qua BFF cả trường hợp thiếu quyền sửa.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
