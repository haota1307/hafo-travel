# 15: Nhắc khởi hành và thay đổi điểm hẹn

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Khách có đơn đủ điều kiện nhận lời nhắc trước giờ tập trung và biết khi lịch trình, giờ hoặc địa điểm của chuyến thay đổi.

**Blocked by:** [01](./01-booking-hold.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 5, 16, 26 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 2, 6, 12, 16, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Với đơn đã xác nhận và chuyến đủ thông tin, kiểm tra trước và tại mốc 24 giờ trước giờ tập trung. Chủ đơn nhận đúng một lời nhắc, mở đúng thông tin chuyến từ chuông.
- [x] Nếu điều kiện chỉ được đáp ứng sau mốc nhắc, áp dụng nhắc bù hiện có trước giờ hẹn. Tạm dừng khi chờ hủy hoặc đổi chuyến. Không nhắc sau giờ tập trung, khi đã khởi hành hoặc khi đơn không còn hợp lệ.
- [x] Thay đổi lịch trình, giờ hoặc điểm hẹn đã lưu chỉ báo cho chủ các đơn bị ảnh hưởng. Đổi giờ trước mốc nhắc làm lịch cũ hết hiệu lực. Thông báo thay đổi và lời nhắc khởi hành không bị gửi lặp vì cùng một thay đổi.
- [x] Kiểm tra qua BFF và website bằng hai tài khoản thuộc hai chuyến khác nhau. Thiếu tài khoản liên kết không suy ra người nhận từ email. Quyết định gửi email, gửi lại thư hoặc lỗi thư không làm phát sinh bản sao in-app.
