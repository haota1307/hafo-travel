# 06: Cài đặt thông báo cá nhân

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Người dùng chọn nhóm muốn nhận và cách báo trên trình duyệt, đồng thời vẫn lưu được các cập nhật bắt buộc.

**Blocked by:** [05](./05-realtime-notifications.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 16, 21, 22 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 14, 15, 23, 24, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Lưu và tải lại cài đặt riêng của hai tài khoản. Âm thanh mặc định tắt. Khi bật, một thông báo mới chỉ phát âm thanh một lần trên tab hoạt động. Thay đổi trạng thái và kết nối lại không phát âm báo cũ.
- [x] Tắt tư vấn mới, đơn mới hoặc nhắc việc thông thường ngăn các mục mới thuộc nhóm đã tắt. Lịch sử và trạng thái đọc cũ không thay đổi. Bật lại cho phép nhận lần phát sinh tiếp theo.
- [x] Cả giao diện và API bảo toàn nhóm bắt buộc về tài khoản, thanh toán, hoàn tiền, hủy đơn hoặc chuyến, đổi giờ hoặc điểm tập trung và việc được giao trực tiếp. Thử trường hợp tắt tư vấn mới nhưng vẫn nhận phân công.
- [x] Tắt cả toast và âm thanh, tải lại trang rồi nhận một mục bắt buộc. Chuông và danh sách vẫn cập nhật mà không hiện toast hoặc phát âm thanh. Đối chiếu thêm với hủy chuyến khi tích hợp.
- [x] Yêu cầu thay đổi cài đặt tài khoản khác không có hiệu lực. Lỗi lưu giữ lại lựa chọn đã lưu, báo lỗi theo ngôn ngữ hiện tại và không thay đổi kênh email.
