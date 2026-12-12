# 03: Thống kê thực thu

**What to build:** Nhân viên tài chính xem riêng tiền đã thu, tiền hoàn và thực thu trong kỳ để đối chiếu dòng tiền qua từng thời điểm giao dịch. [Spec Tổng quan](../../../specs/dashboard-overview.md)

**Blocked by:** [01. Bộ lọc thời gian và KPI đặt tour](01-bo-loc-va-kpi-dat-tour.md)

**Status:** resolved

- [x] Thẻ Thực thu hiển thị tổng tiền đã thu trừ tiền đã hoàn, hai khoản thành phần, đường xu hướng thu nhỏ và mức thay đổi so với kỳ trước. Các khoản tiền dùng VND.
- [x] Chỉ tính các giao dịch thành công theo thời điểm thu hoặc hoàn tương ứng. Bỏ qua khoản chờ thanh toán. Đơn tạo 28/11, thu 02/12, khởi hành 15/12 ghi nhận tiền thu vào ngày 02/12.
- [x] Kiểm tra trường hợp chỉ thu 10 triệu đồng trong tháng 11 và hoàn 3 triệu đồng trong tháng 12. Thực thu hai tháng lần lượt là 10 triệu và âm 3 triệu đồng. Đổi kỳ hoặc tải lại không làm thay đổi khoản thu tháng 11.
- [x] So với kỳ trước dương, hiển thị phần trăm thay đổi. Nếu kỳ trước âm 3 triệu đồng và kỳ này dương 2 triệu đồng, hiển thị tăng 5 triệu đồng. Kỳ trước bằng 0 áp dụng quy tắc **Mới** hoặc **0%**.
- [x] Dùng các giao dịch mẫu gắn với đơn và chuyến của cùng tập dữ liệu, có nhãn **Dữ liệu mẫu**. Chỉ người có quyền Thanh toán & hoàn tiền thấy thông tin tài chính. Chỉ bật liên kết đến Thanh toán & hoàn tiền khi có dữ liệu tương ứng.
- [x] Nghiệm thu trên trang Tổng quan bằng tiếng Việt và tiếng Anh, ở chế độ sáng và tối trên desktop, tablet và mobile. Dùng thành phần chung của dashboard và giữ nguyên backend.
