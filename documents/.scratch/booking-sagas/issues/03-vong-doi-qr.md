# 03: Quản lý vòng đời QR

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Khách có thể mở lại, cấp lại QR hoặc đổi từ cọc sang trả toàn bộ mà vẫn thanh toán đúng khoản trên đơn đã giữ chỗ.

**Blocked by:** 01

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 3, 5, 13 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 5, 6, 12 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Dùng đồng hồ kiểm thử và trang thanh toán để kiểm tra hạn QR khách tự tạo là 15 phút, tối đa đến hạn giữ chỗ của đơn đang chờ. Hiển thị riêng hai thời hạn.
- [x] Mở lại QR còn hạn trả đúng mã hiện tại. Khi mã hết hạn nhưng khoản còn mở và đơn còn hiệu lực, cấp mã mới cho cùng khoản cần thu, giữ nguyên hạn giữ chỗ.
- [x] Đổi từ cọc sang trả toàn bộ khi đủ điều kiện và đã xác nhận lựa chọn sẽ đóng khoản cũ, tạo khoản mới và hướng dẫn khách không dùng QR cũ. Từ chối chuyển nếu khoản đã thu.
- [x] Gửi lại cùng yêu cầu cấp mã hoặc đổi lựa chọn không sinh thêm mã. Kiểm tra qua BFF rằng kết quả từ mã cũ không thể ghi thu lần thứ hai. Ticket 06 kiểm tra việc xử lý tiền thừa.
