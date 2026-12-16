# 11: Tra cứu lịch sử đơn

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên mở tab Lịch sử để xem lại các lần thay đổi, kể cả khi đơn đã hủy.

**Blocked by:** [01](./01-tao-va-xem-don-dat-tour.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Với booking.get_all, xem được thời gian, người thao tác, nội dung và giá trị trước, sau của các thay đổi đã ghi. Phân biệt hệ thống với nhân viên và hiển thị lý do khi có.
- [x] Đối chiếu thao tác tạo và các bản ghi thay đổi có sẵn qua BFF với tab Lịch sử. Người thiếu quyền đọc không truy cập được dữ liệu.
- [x] Lịch sử chỉ đọc, không có thao tác sửa hoặc xóa. Không phụ thuộc Nhật ký quản trị chung.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
