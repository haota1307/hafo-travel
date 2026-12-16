# 07: Quản lý thời hạn giữ chỗ

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên theo dõi hạn giữ chỗ, gia hạn và thấy hệ thống trả chỗ khi hết hạn.

**Blocked by:** [06](./06-xac-nhan-don-thu-cong.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Hiển thị thời gian còn lại dưới trạng thái và bộ lọc Sắp hết hạn. Đúng 2 giờ chưa cảnh báo, còn 119 phút thì đổi màu và lọc được.
- [x] Chỉ booking.update được gia hạn đơn chờ còn hạn. Đơn tạo lúc 20:00 ngày 19/12 cho chuyến 20/12 có hạn tối đa 23:59 ngày 19/12 theo giờ Việt Nam, kể cả khi gia hạn.
- [x] Hạn mới thay thế hạn cũ. Đến hạn, hệ thống tự hủy, trả chỗ một lần, ghi tác nhân hệ thống và lý do. Dashboard tự cập nhật, không gửi thông báo cho khách.
- [x] Kiểm tra qua BFF với thời gian cố định. Nếu xác nhận thành công trước hạn thì giữ chỗ đã xác nhận. Nếu hết hạn trước thì từ chối xác nhận và gia hạn.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
