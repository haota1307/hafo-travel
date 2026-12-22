# 13: Email đặt tour và thanh toán

**What to build:** Chủ tài khoản nhận email về giữ chỗ, kết quả thu tiền và hết hạn qua Notification, kèm liên kết đến đúng đơn.

**Blocked by:** [06. Thanh toán QR SePay](06-pay-by-qr.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 10, 32, 33, 34 tính từ đầu danh sách.

- [x] Kiểm tra tại đầu ra gửi thư thử nghiệm. Địa chỉ nhận là email tài khoản sở hữu đơn dù liên hệ khác. Liên kết trỏ tới chi tiết đúng mã đơn và không cấp quyền cho tài khoản khác.
- [x] Đơn chờ nhận thư ghi đúng hạn thực tế kể cả khi tạo lúc 23:54 và chỉ giữ đến 23:59. Đơn miễn phí nhận thư xác nhận. Nhận cọc và trả đủ nhận thư tương ứng.
- [x] Gửi lại cùng kết quả hoặc thử lại sau mất phản hồi chỉ tạo một thư cho mỗi sự kiện. Dùng luồng cấp lại QR hiện có để kiểm tra QR hết hạn hoặc được cấp lại không tự phát sinh thư. Kết quả hợp lệ đến muộn theo mã cũ chỉ gửi một xác nhận.
- [x] Hết hạn giữ chỗ dẫn đến hủy chỉ gửi một thư nêu lý do, mã đơn và cách liên hệ nếu đã chuyển tiền. Không khẳng định khách chưa chuyển khi giao dịch có thể đang xử lý.
