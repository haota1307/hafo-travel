# 04: Quản lý lịch sử thông báo

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Người dùng đánh dấu, xóa và dọn lịch sử của riêng mình. Hệ thống tự dọn các mục hết thời hạn lưu mà vẫn bảo toàn dữ liệu nghiệp vụ.

**Blocked by:** [03](./03-notification-center.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 18, 19, 20, 25 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 13, 16, 17, 21, 22, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đánh dấu từng mục đã đọc hoặc chưa đọc cập nhật badge, tab Chưa đọc và lịch sử. Lặp lại cùng thao tác không làm sai số đếm. Đánh dấu tất cả đã đọc bao gồm cả trang chưa tải.
- [x] Xóa một mục không ảnh hưởng người nhận khác. Hủy xác nhận xóa hàng loạt giữ nguyên danh sách. Xác nhận xóa tất cả đã đọc giữ lại mọi mục chưa đọc.
- [x] Thử thao tác qua BFF với tài khoản khác phải bị từ chối. Khi ghi lỗi, giao diện khôi phục trạng thái và số đếm đã lưu. Mở lại trang cho cùng kết quả.
- [x] Kiểm tra trước và sau hạn lưu mặc định 180 ngày và với giá trị `NOTIFICATION_RETENTION_DAYS` khác. Chỉ dọn thông báo và liên kết đã hết hạn, giữ cài đặt, đơn và giao dịch gốc.
- [x] Phát lại lệnh sau khi đọc, xóa hoặc dọn lịch sử trong thời gian còn cho phép replay không khôi phục mục hoặc đặt lại số đếm.
