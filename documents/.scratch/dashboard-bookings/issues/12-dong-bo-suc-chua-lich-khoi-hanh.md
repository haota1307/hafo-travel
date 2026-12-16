# 12: Đồng bộ sức chứa với Lịch khởi hành

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên xem số chỗ còn bán và quản lý lịch mà không ảnh hưởng đến các đoàn đã nhận.

**Blocked by:** [06](./06-xac-nhan-don-thu-cong.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Hiển thị số chỗ còn lại trên tổng sức chứa. Khi di chuột thấy tổng, đang giữ còn hạn, đã xác nhận và còn lại. Chuyến mở đủ 10 khách vẫn mở ở 0/10, trả 2 chỗ thì hiển thị 2/10.
- [x] Với 4 chỗ xác nhận và 3 đang giữ, cho giảm xuống 7 nhưng từ chối 6. Chặn đổi ngày, hành trình hoặc xóa chuyến có đơn còn hiệu lực. Kiểm tra qua BFF cả thao tác hàng loạt hiện có.
- [x] Cho tăng sức chứa, đổi giá và đóng mở chuyến. Đóng chuyến giữ nguyên đơn, vẫn cho xác nhận đơn còn hạn, ngăn nhận thêm chỗ. Kiểm tra quyền quản lý lịch hiện có.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
