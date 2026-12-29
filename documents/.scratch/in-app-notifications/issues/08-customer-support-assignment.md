# 08: Phân công nhân viên hỗ trợ khách hàng

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Khi quản lý giao một khách hàng cho nhân viên hỗ trợ, người được giao có thể mở hồ sơ khách từ chuông Dashboard theo quyền hiện tại.

**Blocked by:** [07](./07-inquiry-assignment.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 8, 13, 25 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 9, 12, 13, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đổi nhân viên hỗ trợ qua màn hình quản lý khách hàng. Sau khi Identity lưu thành công, đúng người nhận đủ quyền thấy một thông báo dẫn tới hồ sơ khách. Thay đổi bị từ chối không tạo mục mới.
- [x] Sửa thông tin khác, lưu lại cùng phân công, tự phân công hoặc nhận lại cùng lệnh Kafka không tạo thông báo trùng hay thông báo cho chính người thao tác.
- [x] Chuyển từ A sang B cập nhật mục của A thành Đã chuyển giao nếu A còn quyền, bỏ khỏi số chưa đọc của A và báo B một lần. Đối chiếu cả hai phiên qua BFF và Dashboard.
- [x] Phân công hỗ trợ không cấp quyền xem hồ sơ và không biến người hỗ trợ thành người phụ trách tất cả đơn của khách. Nếu mất quyền xem, nội dung bị ẩn cả khi gọi API trực tiếp.
