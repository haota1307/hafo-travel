# 07: Tiếp tục thanh toán

**What to build:** Khách quay lại từ kết quả thanh toán hoặc Tour đã đặt để tiếp tục trả đúng khoản còn mở, kể cả đơn do nhân viên tạo.

**Blocked by:** [04. Chi tiết đơn đặt tour](04-booking-detail.md), [06. Thanh toán QR SePay](06-pay-by-qr.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 9, 10, 11, 12, 15, 17 tính từ đầu danh sách.

- [x] Nút Xem đơn đặt tour mở đúng chi tiết. Từ đơn chờ, mở lại lúc 10:05 thấy QR cấp lúc 10:00. Mã hết lúc 10:15, cấp lại lúc 10:20 chỉ dùng đến 10:30 nếu đó là hạn giữ chỗ.
- [x] Cấp lại không tạo thêm khoản thu hay gia hạn chỗ. Không cho trả đơn đã hủy, đã đủ tiền hoặc của người khác.
- [x] Khi đổi cọc 3 triệu chưa thu sang trả 10 triệu, nhắc kiểm tra nếu đã chuyển, yêu cầu xác nhận rồi đóng khoản cũ và cảnh báo bỏ mã cũ. Kiểm tra lại nếu tiền về trong khi đổi.
- [x] Đơn liên kết có yêu cầu nhân viên lập giữ đúng hạn và mức cọc riêng, ví dụ 20%. Khi chưa lập yêu cầu, khách trả toàn bộ số dư hoặc liên hệ để thỏa thuận cọc.
