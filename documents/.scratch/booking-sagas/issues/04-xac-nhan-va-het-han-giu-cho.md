# 04: Xác nhận đơn và hết hạn giữ chỗ

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Khách giữ được chỗ đã xác nhận. Khi hết hạn, đơn còn chờ được hủy và chỗ được trả đúng một lần dù có nhiều tác nhân cùng xử lý.

**Blocked by:** 01

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 6, 8, 9, 38 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 7, 8, 33 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Dùng kết quả thu hợp lệ hiện có để kết thúc bước chờ khi cọc đủ hoặc trả toàn bộ. Nhân viên có quyền xác nhận thủ công mà không sinh giao dịch. Các lần thu sau xác nhận được xử lý riêng.
- [x] Qua BFF, kiểm tra đơn đã xác nhận còn nợ không bị hủy ở hạn giữ chỗ cũ. QR hết hạn riêng lẻ không trả chỗ.
- [x] Chạy đồng thời worker hết hạn và thao tác xem đơn. Chỉ một lần chuyển đơn đang chờ sang đã hủy, trả chỗ và yêu cầu đóng khoản thu còn mở. Đơn đã hủy trước đó không bị trả chỗ lần nữa.
- [x] Thử với đơn online sát 23:59 ngày trước khởi hành và đơn nhân viên tạo hộ. Giữ đúng hạn từng loại, ngừng tạo QR khi hết hạn và đồng bộ đóng yêu cầu thu khi Payment phục hồi.
- [x] Loại bỏ xử lý hết hạn trùng trên các đường đọc và xử lý nền thuộc Saga. Hết hạn yêu cầu của khách và hết hạn QR tại Payment vẫn hoạt động độc lập.
