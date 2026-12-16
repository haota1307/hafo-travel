# 15: Thống kê tỷ lệ lấp đầy

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Quản lý xem tỷ lệ lấp đầy theo kỳ và tiến độ nhận khách từng chuyến sắp khởi hành.

**Blocked by:** [12](./12-dong-bo-suc-chua-lich-khoi-hanh.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Tính tổng chỗ đã xác nhận chia cho tổng sức chứa các chuyến khởi hành trong kỳ, kể cả đơn tạo từ kỳ trước. Không tính đơn chờ hoặc đã hủy. Đối chiếu cả kỳ so sánh.
- [x] Chuyến 10 chỗ có 4 đã xác nhận và 3 đang giữ hiển thị 4/10 và 40% trên Tổng quan, trong khi Lịch khởi hành còn 3/10. Thanh tiến độ khớp số liệu BFF.
- [x] Kiểm tra quyền xem đơn và lịch. Khi thiếu quyền đọc đơn, không lộ số chỗ xác nhận. Kỳ không có chuyến hiển thị trạng thái trống, không chia cho 0 hoặc dùng số mẫu.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
