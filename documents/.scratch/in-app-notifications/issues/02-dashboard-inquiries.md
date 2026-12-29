# 02: Thông báo tư vấn trên Dashboard

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Nhân viên mở chuông trên Dashboard để tiếp nhận yêu cầu tư vấn mới và đi thẳng đến yêu cầu cần xử lý.

**Blocked by:** [01](./01-booking-hold.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 7, 14, 16, 25 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 8, 13, 19, 21, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Gửi yêu cầu qua trang Liên hệ, kiểm tra qua BFF và chuông Dashboard. Nếu chưa giao, chỉ nhóm có quyền xem và xử lý tư vấn nhận thông báo. Nếu đã giao hợp lệ, chỉ người phụ trách nhận.
- [x] Người chỉ xem, Admin thiếu quyền xử lý và nhân viên vừa tạo yêu cầu không nhận thông báo thay. Mỗi người hợp lệ nhận tối đa một mục dù có nhiều vai trò.
- [x] Mở mục từ chuông đưa đến đúng yêu cầu. Một nhân viên đọc không làm thay đổi số chưa đọc của đồng nghiệp. Tài khoản khác không đọc hoặc sửa được mục của người nhận.
- [x] Thu hồi quyền xem làm mục biến mất khỏi phản hồi API và số đếm. Mở lại liên kết cũ không truy cập được dữ liệu. Thử lại yêu cầu đã lưu không tạo thông báo trùng.
