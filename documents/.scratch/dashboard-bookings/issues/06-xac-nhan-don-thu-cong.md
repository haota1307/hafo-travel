# 06: Xác nhận đơn thủ công

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên chốt chỗ cho đoàn mà không phát sinh giao dịch hay doanh thu.

**Blocked by:** [01](./01-tao-va-xem-don-dat-tour.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Chỉ người có booking.confirm xác nhận được đơn chờ còn hạn, kể cả khi chuyến đã đóng hoặc mới có thông tin 12/20 khách. Ghi người xác nhận, thời gian và ghi chú.
- [x] Chuyển chỗ đang giữ thành chỗ xác nhận đúng một lần. Với 10 chỗ, 4 đã xác nhận và 3 đang giữ, chỉ còn 3 chỗ có thể đặt.
- [x] Tạo đơn trong ngày đi cần cả booking.create và booking.confirm, xác nhận ngay khi lưu. Thiếu quyền thì ẩn thao tác và BFF từ chối, không để lại đơn chờ.
- [x] Không xác nhận đơn hết hạn. Sau ngày đi, khóa thay đổi đơn và giữ trạng thái Đã xác nhận để thống kê.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
