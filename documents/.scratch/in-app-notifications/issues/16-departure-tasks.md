# 16: Phân công và nhắc việc điều hành

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Nhân viên nhận chuyến hoặc công việc điều hành, mở đúng phần được giao và biết thời điểm cần xử lý theo hạn hiện tại.

**Blocked by:** [07](./07-inquiry-assignment.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 11, 13, 15, 25 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 8, 12, 13, 16, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Giao chuyến và giao một công việc cho hai nhân viên khác nhau. Thông báo mở đúng đối tượng, ưu tiên người được giao đúng việc. Nếu chưa giao hoặc mất quyền thì nhắc nhóm đủ quyền xử lý. Tự giao không báo cho chính người thao tác.
- [x] Chuyển giao từ A sang B giữ lịch sử Đã chuyển giao cho A nếu còn quyền, bỏ khỏi số chưa đọc của A và báo B một lần. Phát lại phân công cũ không đảo kết quả.
- [x] Với việc còn mở, kiểm tra lúc 08:00 giờ Việt Nam ngày liền trước hạn, ngày đến hạn và ngày đầu tiên quá hạn. Mỗi mốc báo một lần. Việc quá hạn có biểu tượng đỏ và không bị nhắc hằng ngày.
- [x] Đổi hạn trước khi gửi làm mốc cũ hết hiệu lực. Hoàn thành việc trước hạn thì ngừng nhắc. Mọi người nhận thấy trạng thái Đã xử lý trên mục cũ, không phát mục hoàn tất riêng.
- [x] Đối chiếu trạng thái công việc qua BFF và Dashboard. Hoàn thành chuyến trong khi vẫn còn việc mở không làm mất lời nhắc của việc đó. Thu hồi quyền xem ẩn nội dung và chặn mở chi tiết.
