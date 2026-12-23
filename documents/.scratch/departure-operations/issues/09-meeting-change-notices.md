# 09: Báo thay đổi điểm hẹn

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên cập nhật giờ hoặc địa điểm, quyết định có thông báo cho khách và theo dõi các thư đã gửi.

**Blocked by:** [07](./07-manual-reminders.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 15, 16, 17, 19, 35 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 12, 15, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Khi lưu thay đổi ngày giờ hoặc địa điểm, hỏi có gửi thông báo không. Từ chối gửi vẫn lưu điểm hẹn trên chuyến và chi tiết đơn. Người chỉ có quyền Sửa không thể gửi thư qua giao diện hay BFF.
- [x] Nếu gửi, cho chọn đơn, xem trước thông tin mới và thêm lời nhắn. Đối chiếu thư thử nghiệm với điểm hẹn mới nhất và các đơn đã chọn.
- [x] Đổi nhiều lần khi còn thư chờ phải hủy thư có nội dung cũ trước khi gửi. Không tự gửi lại thư nhắc chỉ vì đổi giờ. Đối chiếu trạng thái thư bị hủy, thư mới, lịch sử thay đổi và Nhật ký hệ thống.
