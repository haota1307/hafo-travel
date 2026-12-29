# 17: Thông báo hủy chuyến

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Khách biết chuyến bị hủy và lựa chọn áp dụng cho đơn của mình. Nhân viên nhận phân công xử lý từng đơn bị ảnh hưởng và biết khi khách phản hồi.

**Blocked by:** [12](./12-booking-requests.md), [16](./16-departure-tasks.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 3, 5, 12, 13, 15, 22 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 2, 5, 6, 12, 13, 24, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Hủy thành công một chuyến có nhiều đơn. Mỗi chủ đơn nhận thông báo có biểu tượng đỏ với đúng phương án của đơn mình. Gộp kết quả hủy đơn hoặc giải quyết yêu cầu cùng lúc. Hủy thất bại không tạo thông báo thành công.
- [x] Chủ đơn bấm thông báo để xem chi tiết và phương án được phép chọn. Người chỉ trùng thông tin liên hệ không nhận nội dung. Không để lộ đơn khác, ghi chú nội bộ, chứng từ hoặc dữ liệu tài chính ngoài quyền.
- [x] Kiểm tra qua BFF và Dashboard với người phụ trách chuyến khác người được giao xử lý một đơn. Phân công và phản hồi của khách đến đúng người phụ trách trường hợp hủy hoặc nhóm đủ quyền, mở đúng đơn và đúng lần hủy.
- [x] Chuyển giao và xử lý xong cập nhật trạng thái của mục cũ. Gửi lại email hoặc phát lại lệnh không tạo thêm mục. Nếu khách đã đổi sang chuyến khác rồi tiếp tục gặp hủy chuyến, lần hủy mới được phân biệt với lần trước.
- [x] Thông báo hủy chuyến thuộc nhóm bắt buộc và vẫn được lưu khi email lỗi.

Khi tích hợp với cài đặt cá nhân, tắt toast và âm thanh rồi kiểm tra chuông, số chưa đọc và danh sách vẫn cập nhật mà không có âm thanh hoặc toast.
