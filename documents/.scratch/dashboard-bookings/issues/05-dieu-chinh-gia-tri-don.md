# 05: Điều chỉnh giá trị đơn

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên có quyền điều chỉnh giá thấy ngay giá gốc, giảm giá, phụ thu và tổng cuối cùng.

**Blocked by:** [01](./01-tao-va-xem-don-dat-tour.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Kiểm tra booking.adjust_price khi nhập khoản điều chỉnh lúc tạo hoặc sửa. Yêu cầu lý do, chặn tổng âm và giữ nguyên đơn giá từng nhóm.
- [x] Với 2 người lớn giá 7.900.000 VNĐ/người và 1 trẻ em giá 5.900.000 VNĐ, giảm 500.000 VNĐ và phụ thu 300.000 VNĐ cho tổng 21.500.000 VNĐ cả sau khi giá chuyến thay đổi.
- [x] Đọc lại được khoản tiền, lý do và thay đổi trong lịch sử. BFF từ chối chỉnh giá trái quyền, đơn đã hủy hoặc qua ngày đi, không thay đổi tổng tiền.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
