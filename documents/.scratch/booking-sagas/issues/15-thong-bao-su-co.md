# 15: Thông báo realtime khi Saga gặp sự cố

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Người có quyền xử lý nhận cảnh báo trong ứng dụng và mở đúng bước cần can thiệp từ chuông thông báo.

**Blocked by:** 13, 14

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 27, 31, 35 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 24, 35, 37, 40 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Khi hết lượt thử vẫn cần can thiệp, bù thất bại hoặc chưa thể xác minh kết quả tài chính, lưu yêu cầu báo đúng người có quyền xử lý bước đó. Kiểm tra người nhận qua Kafka, SSE và chuông thông báo trên trình duyệt.
- [x] Không gửi cảnh báo sự cố cho lần thử thông thường, thử lại thành công hoặc chờ khách thanh toán. Phát lại cùng sự kiện không nhân đôi thông báo.
- [x] Nhấn thông báo mở đúng chi tiết Saga. Kiểm tra lại quyền khi mở kể cả khi người nhận đã bị thu hồi quyền. Không đưa thông tin nhạy cảm vào nội dung cảnh báo.
- [x] Ngắt Notification rồi khôi phục. Trạng thái nghiệp vụ đã ghi được giữ nguyên, yêu cầu trong Outbox được chuyển đúng một lần về phía người nhận.
