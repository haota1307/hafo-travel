# 05: Thống kê khách hàng mới

**What to build:** Người quản lý xem số tài khoản khách hàng được tạo trong kỳ và mức thay đổi so với kỳ trước trên thẻ Khách hàng mới. [Spec Tổng quan](../../../specs/dashboard-overview.md)

**Blocked by:** [01. Bộ lọc thời gian và KPI đặt tour](01-bo-loc-va-kpi-dat-tour.md)

**Status:** resolved

- [x] Thẻ đếm tài khoản khách hàng theo ngày tạo, độc lập với số đơn và số người đi tour. Một tài khoản mới đặt cho 5 người chỉ đóng góp 1 khách hàng mới. Tài khoản đã tạo từ kỳ trước đặt thêm tour không làm tăng chỉ số này.
- [x] Khi đổi kỳ, giá trị, đường xu hướng thu nhỏ và mức thay đổi cập nhật cùng nhau. Kiểm tra trường hợp kỳ trước có 10 tài khoản và kỳ này có 8, thẻ hiển thị giảm 20%. Nếu kỳ trước bằng 0, áp dụng quy tắc **Mới** hoặc **0%**.
- [x] Khi chưa có API thống kê theo kỳ, thẻ dùng dữ liệu mẫu chung, có nhãn **Dữ liệu mẫu** và ổn định khi tải lại. Không lấy số bản ghi của một trang danh sách làm tổng số trong kỳ.
- [x] Chỉ người có quyền xem Tài khoản khách hàng thấy thẻ. Chỉ bật liên kết tới danh sách tài khoản khách hàng khi có quyền và có dữ liệu tương ứng. Ẩn thẻ không để lại ô trống.
- [x] Nghiệm thu trên trang Tổng quan bằng tiếng Việt và tiếng Anh, ở chế độ sáng và tối trên desktop, tablet và mobile. Dùng thành phần chung của dashboard và giữ nguyên backend.
