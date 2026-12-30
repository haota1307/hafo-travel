# 05: Tiếp nhận và đồng bộ kết quả chuyển khoản

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** BookingPaymentSettlementSaga ghi nhận kết quả chuyển khoản hợp lệ một lần và chuyển kết quả cho đúng lần đặt tour đang chờ.

**Blocked by:** 04

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 6, 12, 13, 38 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 7, 9, 27 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Dùng webhook SePay giả lập và tác vụ tra cứu cùng phát hiện một giao dịch. Đọc lại qua BFF thấy đúng một khoản thu, số dư và trạng thái xác nhận đúng cho cả cọc và trả toàn bộ.
- [x] Đối chiếu thời điểm ngân hàng ghi nhận, khoản cần thu, yêu cầu thanh toán, giao dịch và hiệu lực đơn trước khi áp dụng. Không chuyển tín hiệu của đơn khác vào bước chờ.
- [x] Sự kiện Kafka đến trước khi ghi xong bước chờ được áp dụng một lần khi sẵn sàng. Phát lại sự kiện hoặc khởi động lại consumer không tăng số đã thu hay xác nhận đơn lần nữa.
- [x] Tín hiệu đến muộn hoặc trái với kết quả đã ghi vẫn tra cứu được mà không làm lùi tiến độ. Giữ consumer và Outbox hiện có, bỏ đường ghi nhận trùng cho sự kiện đã được Saga xử lý.
