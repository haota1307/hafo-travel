# 08: Biểu đồ xu hướng kinh doanh

**What to build:** Người quản lý chuyển giữa Thực thu, Đơn đặt tour và Lượt khách trên biểu đồ vùng để so sánh kỳ đã chọn với kỳ trước. [Spec Tổng quan](../../../specs/dashboard-overview.md)

**Blocked by:** [01. Bộ lọc thời gian và KPI đặt tour](01-bo-loc-va-kpi-dat-tour.md), [03. Thống kê thực thu](03-thuc-thu.md)

**Status:** resolved

- [x] Biểu đồ dùng màu chủ đạo và đường liền cho kỳ thống kê, nét đứt cho kỳ so sánh. Chú thích phân biệt rõ hai kỳ. Trục thời gian chuyển giữa giờ, ngày và tháng theo khoảng lọc.
- [x] Đổi tab hoặc đổi kỳ cập nhật đường biểu diễn, nhãn, đơn vị và giá trị chi tiết ở mỗi mốc. Kiểm tra một mốc bằng cách di chuột trên desktop và chạm trên màn hình cảm ứng.
- [x] Tổng các mốc từng kỳ khớp thẻ tương ứng. Đơn tạo 28/11 và thu tiền 02/12 xuất hiện ở ngày tạo trên tab Đơn đặt tour và ngày giao dịch trên tab Thực thu. Khoản hoàn giữ đúng dấu và đúng ngày.
- [x] Chỉ quyền tài chính cho phép xem Thực thu. Quyền Đơn đặt tour cho phép xem hai tab còn lại. Khi thiếu quyền tài chính, không có số tiền trong tab, chú thích hoặc nội dung chi tiết. Khi không có tab hợp lệ, ẩn cả khối.
- [x] Hiển thị nhãn **Dữ liệu mẫu** khi áp dụng và trạng thái trống khi không có dữ liệu. Trên desktop biểu đồ chiếm khoảng 65% hàng khi có biểu đồ trạng thái bên cạnh, tự mở rộng khi hiển thị riêng.
- [x] Nghiệm thu trên trang Tổng quan bằng tiếng Việt và tiếng Anh, ở chế độ sáng và tối trên desktop, tablet và mobile. Dùng thành phần chung của dashboard và giữ nguyên backend.
