# 07: Thống kê tỷ lệ lấp đầy

**What to build:** Người điều hành xem tỷ lệ chỗ đã xác nhận trên tổng sức chứa của các chuyến có ngày khởi hành trong kỳ thống kê. [Spec Tổng quan](../../../specs/dashboard-overview.md)

**Blocked by:** [01. Bộ lọc thời gian và KPI đặt tour](01-bo-loc-va-kpi-dat-tour.md)

**Status:** resolved

- [x] Tỷ lệ lấp đầy xuất hiện ở phần kinh doanh và thay đổi theo kỳ đã chọn. Chọn chuyến theo ngày khởi hành và cộng số chỗ thuộc đơn đã xác nhận của các chuyến đó, kể cả đơn tạo từ kỳ trước.
- [x] Đơn xác nhận cho 5 người tạo 28/11, thu 02/12 và khởi hành 15/12 đóng góp 5 chỗ vào tháng 12. Đơn chờ thanh toán và đã hủy không đóng góp chỗ xác nhận.
- [x] Kiểm tra với hai chuyến có 4/10 và 20/20 chỗ đã xác nhận. Kết quả chung là 24/30, tức 80%. Kỳ không có chuyến hiển thị trạng thái trống.
- [x] Chỉ người có cả quyền xem Lịch khởi hành và Đơn đặt tour thấy tỷ lệ. Khi thiếu một trong hai quyền, khối được ẩn và bố cục thu gọn.
- [x] Sử dụng chuyến và đơn trong cùng tập dữ liệu mẫu có nhãn **Dữ liệu mẫu** khi chưa có thống kê thực. Giữ nguyên danh sách chuyến thực, không ghép số đặt chỗ mẫu vào sức chứa thực.
- [x] Nghiệm thu trên trang Tổng quan bằng tiếng Việt và tiếng Anh, ở chế độ sáng và tối trên desktop, tablet và mobile. Dùng thành phần chung của dashboard và giữ nguyên backend.
