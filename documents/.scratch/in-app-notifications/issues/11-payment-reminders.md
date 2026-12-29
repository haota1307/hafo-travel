# 11: Nhắc thanh toán và hết hạn giữ chỗ

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Khách được nhắc khi còn thời gian thanh toán và biết lý do nếu đơn bị hủy do hết hạn giữ chỗ.

**Blocked by:** [01](./01-booking-hold.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 1, 2, 16 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 2, 12, 16, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Với đơn chờ thanh toán, kiểm tra ngay trước và tại mốc còn 10 phút giữ chỗ. Chủ đơn nhận đúng một lời nhắc mở đúng đơn cần thanh toán.
- [x] Đơn còn thiếu tiền được nhắc lúc 00:00 trước ngày khởi hành 3 ngày. Đơn đã xác nhận còn số dư được nhắc trước hạn thanh toán 24 giờ. Hạn là 23:59 ngày liền trước ngày đi, theo giờ Việt Nam.
- [x] Chạy lại cùng mốc, thử gửi trễ hoặc đổi lịch không phát lời nhắc trùng hay đã hết hiệu lực. Bỏ qua mốc đã qua khi tạo đơn, đơn đã hủy, đã trả đủ hoặc đang chờ xử lý yêu cầu hủy hay đổi chuyến.
- [x] Khi hết giữ chỗ dẫn đến hủy, khách nhận đúng một thông báo hủy nêu mã đơn và lý do. Không kết luận khách chưa chuyển tiền khi giao dịch có thể còn đang xử lý.
- [x] Dùng thời gian giả lập để đối chiếu các mốc qua BFF và chuông của chủ đơn. Các lời nhắc thanh toán thuộc nhóm bắt buộc.

Khi tích hợp với cài đặt cá nhân, kiểm tra rằng tắt nhắc việc thông thường vẫn cho phép nhận thông báo thanh toán.
