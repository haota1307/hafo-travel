# 10: Hủy đơn trực tiếp

**What to build:** Khách tự trả chỗ cho đơn đang chờ chưa thu tiền mà không cần nhân viên duyệt.

**Blocked by:** [04. Chi tiết đơn đặt tour](04-booking-detail.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 17, 23, 26 tính từ đầu danh sách.

- [x] Chỉ cho hủy trực tiếp đơn chờ còn hạn chưa thu tiền của chính khách. Chọn lý do và xác nhận mới hủy. Thoát hộp thoại thì đơn và chỗ giữ nguyên.
- [x] Dùng đơn có QR tạo từ dashboard để kiểm tra hủy thành công trả chỗ, vô hiệu hóa QR, ghi lịch sử và chuyển sang tab Đã hủy. Thử lại không trả chỗ lần hai.
- [x] Kiểm tra lại khi xác nhận. Chặn hủy trực tiếp qua HTTP nếu vừa nhận tiền, đã xác nhận kể cả đơn miễn phí, đã hủy, đã tới ngày đi hoặc sai chủ đơn.
