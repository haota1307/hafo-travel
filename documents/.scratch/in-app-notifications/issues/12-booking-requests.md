# 12: Đơn mới và yêu cầu hủy, đổi chuyến

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Nhân viên nhận đơn mới hoặc yêu cầu hủy, đổi chuyến và mở đúng đơn để xử lý. Chủ đơn nhận kết quả cuối cùng kể cả khi yêu cầu hết hạn.

**Blocked by:** [02](./02-dashboard-inquiries.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 3, 9, 13, 16 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 5, 8, 10, 13, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Khách tự tạo đơn vẫn nhận xác nhận tương ứng. Nhân viên có quyền xử lý và đang nhận nhóm đơn mới thấy một mục mở đúng đơn. Người vừa tạo đơn nội bộ không nhận thông báo cho chính thao tác đó.
- [x] Gửi yêu cầu hủy hoặc đổi chuyến qua tài khoản khách. Đối chiếu qua BFF và Dashboard để xác nhận chỉ nhóm đủ quyền xử lý thao tác đó nhận yêu cầu và mở được phần yêu cầu trên đơn.
- [x] Khi chấp nhận, gộp kết quả duyệt với thay đổi trên đơn. Hủy chỉ báo một lần kèm lý do. Đổi chuyến chỉ báo một lần kèm chuyến mới và chênh lệch nếu có. Hủy hoặc đổi trực tiếp thành công cũng báo đúng kết quả cho chủ đơn.
- [x] Từ chối hoặc hết hạn thông báo đúng kết quả cho khách, không mô tả đơn đã thay đổi. Khi yêu cầu kết thúc, mục công việc cũ của nhân viên không còn báo cần xử lý.
- [x] Phát lại cùng kết quả không tạo bản sao. Yêu cầu mới hợp lệ sau khi yêu cầu trước đã kết thúc có lịch sử riêng và mở đúng lần yêu cầu.
