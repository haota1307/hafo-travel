# 04: Biểu đồ trạng thái đơn

**What to build:** Nhân viên kinh doanh xem số lượng và tỷ lệ đơn theo trạng thái trong kỳ, rồi đi đến danh sách tương ứng khi trang đích hỗ trợ. [Spec Tổng quan](../../../specs/dashboard-overview.md)

**Blocked by:** [01. Bộ lọc thời gian và KPI đặt tour](01-bo-loc-va-kpi-dat-tour.md)

**Status:** resolved

- [x] Biểu đồ vành khuyên dùng chính các đơn tạo trong kỳ của thẻ Đơn đặt tour. Tổng số ở giữa khớp với thẻ sau mỗi lần đổi kỳ.
- [x] Chú thích hiển thị số lượng và tỷ lệ Đã xác nhận, Chờ thanh toán và Đã hủy. Màu khớp với badge trạng thái trên dashboard.
- [x] Kiểm tra với 8 đơn gồm 6 đã xác nhận, 1 chờ thanh toán và 1 đã hủy. Tỷ lệ lần lượt là 75%, 12,5% và 12,5%. Kỳ rỗng hiển thị trạng thái trống, không hiển thị tỷ lệ không xác định.
- [x] Chỉ người có quyền xem Đơn đặt tour thấy biểu đồ. Hiển thị nhãn **Dữ liệu mẫu** cho số liệu minh họa. Chỉ cho nhấn vào trạng thái khi có thể mở đúng danh sách được lọc với dữ liệu tương ứng. Giữ nguyên bộ lọc của trang đích.
- [x] Biểu đồ có thể hiển thị độc lập. Khi có cả biểu đồ xu hướng và đủ chiều rộng, biểu đồ trạng thái nằm bên phải. Trên mobile, hai biểu đồ xếp dọc.
- [x] Nghiệm thu trên trang Tổng quan bằng tiếng Việt và tiếng Anh, ở chế độ sáng và tối trên desktop, tablet và mobile. Dùng thành phần chung của dashboard và giữ nguyên backend.
