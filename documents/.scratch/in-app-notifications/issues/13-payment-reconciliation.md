# 13: Giao dịch cần đối soát

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Nhân viên tài chính mở giao dịch cần đối soát từ chuông. Khi một người hoàn tất, đồng nghiệp biết giao dịch đã xử lý mà không phải mở lại từng giao dịch.

**Blocked by:** [02](./02-dashboard-inquiries.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 10, 13, 20, 25 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 3, 11, 13, 16, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Tạo tình huống giao dịch cần đối soát, kể cả khi chưa tìm thấy đơn. Mục Cần chú ý mở đúng giao dịch. Người được giao đủ quyền nhận trước, nếu không có thì nhóm đủ quyền đối soát nhận. Không gửi xác nhận thanh toán sai cho khách.
- [x] Đối chiếu qua BFF với năm nhân viên cùng nhận. Một người đọc chỉ giảm số chưa đọc của người đó. Người chỉ xem giao dịch không nhận yêu cầu xử lý.
- [x] Khi đối soát thành công, cả năm thấy mục chuyển thành Đã xử lý, có người và thời điểm xử lý khi có dữ liệu. Mục không còn tính vào số chưa đọc và không phát thêm mục báo hoàn tất.
- [x] Đối soát thất bại giữ nhu cầu xử lý. Khi Payment gửi lại kết quả hoặc lệnh cũ tới muộn, giao dịch đã xử lý không xuất hiện lại như việc mới. Mất quyền xem làm mục biến mất khỏi chuông và API.
