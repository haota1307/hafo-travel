# 01: Thông báo giữ chỗ đầu tiên

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Khách vừa giữ chỗ thấy mã đơn và hạn thanh toán trên chuông của website. Từ chuông, khách mở được đơn của mình ngay cả khi email chưa đến.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 1, 14, 16, 23, 26 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 2, 6, 10, 16, 17, 18, 20, 21, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Tạo đơn chờ thanh toán qua BFF. Sau khi Booking lưu thành công, chủ đơn thấy đúng một mục chưa đọc, đúng mã đơn, thời điểm và hạn giữ chỗ. Mở chuông giữ nguyên số đếm, bấm mục đánh dấu đã đọc và mở đúng đơn.
- [x] Đổi giữa tiếng Việt và tiếng Anh hiển thị lại nội dung từ mã loại và dữ liệu đã lưu. Tải lại trang giữ nguyên trạng thái đọc. Đơn bị từ chối hoặc giao dịch bị hủy trước khi lưu không sinh thông báo.
- [x] Chỉ tài khoản sở hữu đơn đọc và thao tác được với mục này. Đơn chưa liên kết không gửi in-app cho tài khoản trùng email hay số điện thoại liên hệ.
- [x] Kiểm chứng luồng Outbox của Booking qua Kafka, Notification lưu bằng TypeORM trong PostgreSQL riêng và BFF đọc lại qua gRPC. Khi Kafka hoặc Notification tạm dừng, đơn vẫn được giữ và thông báo xuất hiện đúng một lần sau phục hồi.
- [x] Thử lại và phát lại từ DLT không tạo bản sao hay đặt lại trạng thái đọc. Bật tính năng không đưa lịch sử cũ vào chuông. Hai đơn khác nhau của cùng khách vẫn có hai mục.
- [x] Khi email lỗi, khách vẫn nhận được mục giữ chỗ. Khi in-app gián đoạn, email hiện có vẫn được xử lý.
