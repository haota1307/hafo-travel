# 05: Thông báo realtime

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Người đang mở website nhận cập nhật trực tiếp và có thể đi tới chi tiết từ toast. Nhiều tab cùng hiển thị đúng số chưa đọc khi kết nối thay đổi.

**Blocked by:** [02](./02-dashboard-inquiries.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 14, 16, 20, 21, 24, 25 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 13, 18, 21, 23, 25, 26, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Mở SSE qua BFF trước khi tạo đơn hoặc yêu cầu tư vấn. Sau khi lưu và phát tín hiệu qua Redis Pub/Sub, chỉ các phiên của người nhận có cập nhật. Đọc lại qua HTTP và đối chiếu badge, danh sách mà không cần tải lại.
- [x] Chỉ một tab hoạt động hiện toast trong 5 giây. Đóng sớm được, bấm xem chi tiết mở đúng đối tượng và đánh dấu đã đọc. Nhiều mục đến gần nhau không phát dồn toast hoặc mất lịch sử.
- [x] Đồng bộ số đếm và trạng thái giữa các tab và thiết bị qua tín hiệu thay đổi. Thử bằng thao tác đọc từ chuông. Kiểm tra thêm thao tác hàng loạt, xóa và chuyển giao khi tích hợp các luồng tương ứng.
- [x] Ngắt SSE hoặc Redis Pub/Sub. Giao diện vẫn đọc được dữ liệu đã lưu, kiểm tra mỗi 30 giây và tự kết nối lại. Phục hồi thì dừng polling, không phát lại toast hoặc âm báo cho mục cũ.
- [x] Khi mở lại website, mục nhận lúc ngoại tuyến xuất hiện trong lịch sử. Hết phiên, đăng xuất hoặc đổi tài khoản không để lộ nội dung, tín hiệu, badge hay cache của tài khoản cũ.
