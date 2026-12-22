# 14: Email hủy và đổi chuyến

**What to build:** Chủ tài khoản biết kết quả hủy hoặc đổi chuyến qua một email gắn với thay đổi thực tế của đơn.

**Blocked by:** [10. Hủy đơn trực tiếp](10-cancel-unpaid.md), [12. Yêu cầu đổi chuyến](12-departure-change.md), [13. Email đặt tour và thanh toán](13-booking-emails.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 25, 29, 32, 33, 35 tính từ đầu danh sách.

- [x] Hủy trực tiếp hoặc duyệt hủy chỉ gửi một xác nhận hủy cho mỗi lần hủy thành công. Đơn đã thu tiền có hướng dẫn liên hệ xử lý hoàn tiền.
- [x] Duyệt đổi chuyến chỉ gửi một thư có lịch mới và chênh lệch giá. Không gửi riêng thêm thư duyệt. Khi từ chối, khách nhận kết quả và đơn giữ nguyên.
- [x] Yêu cầu hủy hết hạn ngày đi, yêu cầu đổi hết hạn theo ngày sớm hơn của hai chuyến. Mỗi trường hợp gửi thư hướng dẫn liên hệ hỗ trợ, không thông báo nhầm đơn đã hủy.
- [x] Kiểm tra đầu ra Notification với liên hệ khác email tài khoản và phát lại sự kiện. Chỉ chủ tài khoản nhận thư, đúng liên kết chi tiết và không nhận trùng.
