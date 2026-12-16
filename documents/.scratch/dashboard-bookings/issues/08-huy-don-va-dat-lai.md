# 08: Hủy đơn và đặt lại

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên hủy đơn có lý do, tra cứu đơn cũ và dùng thông tin đó để đặt lại.

**Blocked by:** [06](./06-xac-nhan-don-thu-cong.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Với booking.cancel, hủy được đơn chờ còn hạn hoặc đã xác nhận đến hết ngày đi, kể cả chuyến đóng. Chọn lý do theo spec, ghi chú tùy chọn. Thiếu quyền hoặc lý do thì BFF từ chối.
- [x] Trả đúng số chỗ một lần, lưu lịch sử cùng lý do và giữ đơn để tra cứu. Đơn đã hủy chỉ đọc, không xóa hoặc khôi phục.
- [x] Tạo đơn từ đơn cũ điền sẵn thông tin. Khi lưu cần booking.create, kiểm tra lại điều kiện đặt và cấp mã mới. Đơn cũ không thay đổi.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
