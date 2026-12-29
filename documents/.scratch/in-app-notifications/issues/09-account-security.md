# 09: Thông báo bảo mật tài khoản

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Chủ tài khoản nhận thông báo khi mật khẩu được thay đổi hoặc đặt lại, hoặc khi liên kết Google thành công. Mở thông báo đưa người nhận về tài khoản của mình.

**Blocked by:** [01](./01-booking-hold.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 6, 22, 23 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 7, 13, 14, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Hoàn tất đổi hoặc đặt lại mật khẩu qua luồng tài khoản hiện có. Sau khi đăng nhập, chủ tài khoản thấy đúng một thông báo cho thay đổi đã lưu. Yêu cầu cấp liên kết đặt lại hoặc liên kết không hợp lệ không sinh thông báo thành công.
- [x] Liên kết Google thành công tạo một mục. Đăng nhập lại bằng liên kết đã có, liên kết bị từ chối hoặc thử lại cùng thao tác không tạo thêm mục.
- [x] Đọc lại qua BFF với hai phiên và kiểm tra chuông bằng cả hai ngôn ngữ. Chỉ chủ tài khoản thấy nội dung và mở đúng tài khoản. Không đưa mật khẩu, mã xác nhận hoặc liên kết đặt lại vào thông báo.
- [x] Thông báo thuộc nhóm bắt buộc. Lỗi gửi email không làm mất kết quả đã lưu, lỗi in-app không thay đổi quy trình xác minh hoặc gửi email hiện tại.
