# 07: Phân công và nhắc lịch tư vấn

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Nhân viên nhận yêu cầu tư vấn được giao và lời nhắc đúng ngày hẹn. Khi đổi người phụ trách hoặc đóng yêu cầu, người nhận biết việc nào đã kết thúc.

**Blocked by:** [02](./02-dashboard-inquiries.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 7, 13, 22, 25 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 8, 12, 13, 15, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Phân công một yêu cầu hoặc nhiều yêu cầu qua Dashboard, đối chiếu hộp thông báo qua BFF của từng người. Mỗi phân công thực sự thay đổi tạo đúng một mục cho người được giao đủ quyền. Lưu lại cùng người hoặc tự giao không phát thêm mục.
- [x] Khi chuyển từ A sang B, A còn quyền thấy Đã chuyển giao và không còn số chưa đọc của việc cũ. B nhận đúng một mục mở đúng yêu cầu. Phát lại lần giao cũ không đảo kết quả.
- [x] Đến 08:00 giờ Việt Nam ngày hẹn, yêu cầu chưa đóng được nhắc một lần. Ưu tiên người phụ trách còn đủ quyền, nếu chưa giao hoặc mất quyền thì nhắc nhóm xử lý. Đổi ngày hẹn hoặc đóng trước khi nhắc làm mốc cũ hết hiệu lực.
- [x] Đóng yêu cầu cập nhật mục công việc liên quan thành Đã xử lý cho mọi người nhận còn quyền. Lịch sử được giữ, số chưa đọc giảm và không phát mục báo hoàn tất riêng.
- [x] Phân biệt thông báo giao việc trực tiếp bắt buộc với thông báo chung về tư vấn mới.

Khi tích hợp với cài đặt cá nhân, kiểm tra trên trình duyệt rằng người tắt nhóm tư vấn mới vẫn nhận việc được giao trực tiếp.
