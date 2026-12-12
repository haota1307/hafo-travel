# 01: Bộ lọc thời gian và KPI đặt tour

**What to build:** Người quản lý chọn kỳ thống kê trên trang Tổng quan để xem số đơn đặt tour và lượt khách, so sánh với kỳ trước và nhận ra xu hướng trên từng thẻ. [Spec Tổng quan](../../../specs/dashboard-overview.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Bộ lọc thay ngày hiện tại ở góc trên bên phải, mặc định chọn **Tháng này** theo giờ Việt Nam. Người dùng chọn được Hôm nay, 7 ngày qua, 30 ngày qua, Tháng trước, Quý này, Năm nay hoặc khoảng tùy chọn bằng bộ chọn ngày như ở Nhật ký quản trị.
- [x] Ngày 12/12, Tháng này so sánh 01/12–12/12 với 01/11–12/11. Tháng trước so sánh toàn bộ tháng 11 với tháng 10. Quý và năm đang diễn ra so với phần tương ứng của kỳ trước. Hôm nay so với hôm qua đến cùng giờ. Khoảng 7 ngày, 30 ngày và tùy chọn so với khoảng liền trước cùng số ngày.
- [x] Đổi kỳ cập nhật đồng bộ các khối kinh doanh đang hiển thị. Số yêu cầu cần liên hệ lại hôm nay và các chuyến sắp đi vẫn phản ánh ngày hiện tại.
- [x] Dữ liệu mẫu chung trải trên 24 tháng gần nhất, có biến động theo ngày, cuối tuần và mùa du lịch. Nhãn **Dữ liệu mẫu** hiển thị ngay tại khối sử dụng. Tải lại cùng ngày và cùng kỳ giữ nguyên kết quả.
- [x] Đơn đặt tour đếm cả ba trạng thái theo ngày tạo. Lượt khách chỉ cộng người trong các đơn đã xác nhận của tập đó. Một đơn đã xác nhận cho 5 người tạo 28/11, thu tiền 02/12 và khởi hành 15/12 đóng góp 1 đơn và 5 lượt khách vào tháng 11.
- [x] Mỗi thẻ có biểu tượng, tổng số, đường xu hướng thu nhỏ và mức thay đổi. Kỳ trước có 10 đơn, kỳ này 12 đơn thì hiển thị tăng 20%. Từ 0 lên 12 hiển thị **Mới**, cả hai bằng 0 hiển thị **0%**.
- [x] Chỉ người có quyền xem Đơn đặt tour thấy hai thẻ. Thẻ Đơn đặt tour mở danh sách đơn, thẻ Lượt khách mở danh sách đơn đã xác nhận khi trang đích hỗ trợ và dữ liệu tương ứng tồn tại. Giữ ngôn ngữ khi điều hướng.
- [x] Ẩn khối thiếu quyền và thu gọn bố cục. Khi người dùng được vào Tổng quan nhưng không xem được khối nào, trang hiển thị thông báo phù hợp. Khi đủ bốn thẻ, desktop hiển thị một hàng, tablet hai thẻ mỗi hàng, mobile một hoặc hai thẻ tùy chiều rộng.
- [x] Nghiệm thu trên trang Tổng quan bằng tiếng Việt và tiếng Anh, ở chế độ sáng và tối trên desktop, tablet và mobile. Dùng thành phần chung của dashboard và giữ nguyên backend.
