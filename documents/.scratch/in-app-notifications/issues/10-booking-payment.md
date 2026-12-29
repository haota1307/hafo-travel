# 10: Xác nhận đơn và thanh toán

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Khách phân biệt đã nhận cọc, đã thanh toán đủ và đã xác nhận đơn. Khi nhiều thay đổi cùng xác nhận một kết quả, khách chỉ nhận một thông báo.

**Blocked by:** [01](./01-booking-hold.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 2, 16, 26 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 3, 4, 10, 16, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Thanh toán đủ ngay lần đầu và xác nhận đơn thành công tạo một mục mới thể hiện cả hai kết quả. Khách mở từ chuông tới đúng chi tiết đơn và khoản thanh toán.
- [x] Thu cọc rồi trả đủ tạo hai mục tương ứng với hai lần thu. Đơn miễn phí được xác nhận có thông báo xác nhận đúng nội dung, không mô tả là đã thu tiền.
- [x] Chỉ báo kết quả sau khi Booking ghi nhận. Giao dịch cần đối soát, cấp lại QR hoặc thông điệp Payment đến sau khi đơn bị hủy không tạo xác nhận sai.
- [x] Qua HTTP của BFF, đối chiếu trạng thái đơn với hộp của chủ đơn và của tài khoản khác. Cùng khoản thu được gửi lại không làm tăng số mục hoặc số chưa đọc. Không phát thông báo thu tiền thành công đại trà cho nhân viên.
