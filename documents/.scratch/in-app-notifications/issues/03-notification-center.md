# 03: Trung tâm thông báo

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Khách hàng và nhân viên đọc nhanh từ chuông, lọc lịch sử và mở lại đúng nghiệp vụ trên giao diện của từng khu vực.

**Blocked by:** [02](./02-dashboard-inquiries.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 14, 15, 16, 17, 23, 25 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 13, 19, 20, 21, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Kiểm tra cả hai chuông với 0, 10 và 100 mục chưa đọc. Badge ẩn ở 0 và hiện `99+` ở 100. Mở chuông không đổi số đếm. Mỗi tab Tất cả và Chưa đọc hiện tối đa 10 mục phù hợp mới nhất, nhóm theo ngày.
- [x] Mỗi mục có biểu tượng nghiệp vụ, tiêu đề, mô tả, thời gian và chấm xanh lá nếu chưa đọc. Biểu tượng và nền tròn dùng màu info, warning và error tương ứng với Thông thường, Cần chú ý và Quan trọng. Tên mức có thể đọc qua trình đọc màn hình hoặc khi trỏ vào biểu tượng. Thứ tự vẫn theo thời gian.
- [x] Xem tất cả thông báo mở `/account/notifications` cho khách hoặc `/dashboard/notifications` cho nhân viên, giữ locale và theme. Bấm một mục mở đúng đối tượng và đánh dấu đã đọc.
- [x] Kết hợp trạng thái đọc, loại và khoảng ngày, đối chiếu hai trang liên tiếp với kết quả đã lọc, sắp xếp và phân trang tại server. Số chưa đọc toàn hộp không phụ thuộc trang đang xem.
- [x] Chuyển ngôn ngữ cập nhật cả lịch sử. Phân biệt đang tải, hộp trống, không khớp bộ lọc và lỗi tải có thể thử lại. Mục mất quyền không xuất hiện qua tìm lọc.
