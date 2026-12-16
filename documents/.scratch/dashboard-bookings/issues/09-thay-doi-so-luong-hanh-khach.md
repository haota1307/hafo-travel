# 09: Thay đổi số lượng hành khách

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên sửa quy mô đoàn và xem ngay số chỗ, chi phí và tiến độ danh sách sau thay đổi.

**Blocked by:** [04](./04-danh-sach-hanh-khach.md), [05](./05-dieu-chinh-gia-tri-don.md), [06](./06-xac-nhan-don-thu-cong.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Với booking.update, tăng giảm khách trên đơn còn hiệu lực đến hết ngày đi. Luôn giữ ít nhất một người lớn. Thay đổi số chỗ hoặc giá trị đơn đã xác nhận cần lý do.
- [x] Khách thêm cùng nhóm dùng giá đã lưu. Nhóm chưa có đơn giá dùng giá hiện tại của chuyến và lưu lại. Thiếu giá thì không lưu. Tính lại tổng với giảm giá và phụ thu, không để tổng âm.
- [x] Tăng khách cần chuyến mở và đủ chỗ tại thời điểm lưu. Giảm khách trả đúng phần chênh lệch. BFF từ chối thao tác không hợp lệ và giữ nguyên đơn, giá và số chỗ.
- [x] Mở lại đơn thấy số lượng từng nhóm, tổng tiền, tiến độ hành khách và lịch sử khớp thay đổi.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
