# 15: Email nhắc thanh toán

**What to build:** Khách nhận lời nhắc đúng lúc khi còn khoản phải trả, kể cả khi lịch hoặc trạng thái đơn đã thay đổi.

**Blocked by:** [08. Thanh toán phần còn lại](08-pay-balance.md), [12. Yêu cầu đổi chuyến](12-departure-change.md), [13. Email đặt tour và thanh toán](13-booking-emails.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 33, 34, 35 tính từ đầu danh sách.

- [x] Kiểm soát đồng hồ theo giờ Việt Nam. Kiểm tra nhắc trước hạn giữ chỗ 10 phút, trước ngày khởi hành 3 ngày nếu chưa trả đủ và trước hạn trả phần còn lại 24 giờ.
- [x] Mỗi loại nhắc tối đa một lần dù xử lý lặp. Chỉ gửi email tài khoản sở hữu đơn và kèm liên kết đúng đơn. Tạo lúc 23:54 giữ đến 23:59 không gửi bù mốc 10 phút.
- [x] Kiểm tra lại đơn ngay trước khi gửi. Không gửi cho đơn đã hủy, miễn phí, trả đủ hoặc đang chờ hủy hay đổi chuyến. Sau đổi chuyến, không gửi theo mốc cũ nếu mốc đó không còn áp dụng.
- [x] Dùng đầu ra gửi thư thử nghiệm để kiểm tra ngay trước, đúng và sau mốc, kể cả khi khách vừa trả đủ hoặc vừa gửi yêu cầu.
