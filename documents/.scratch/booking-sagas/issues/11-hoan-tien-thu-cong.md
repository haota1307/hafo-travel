# 11: Ghi nhận và phục hồi hoàn tiền thủ công

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Nhân viên ghi nhận khoản đã thực trả bên ngoài hệ thống. BookingRefundSaga dùng phiếu tại Payment để phục hồi số tiền trên đơn khi mất phản hồi và cho phép bổ sung chứng từ sau.

**Blocked by:** 01

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 23, 24, 25, 26 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 21, 22, 23, 28, 29 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Qua BFF, mô phỏng Payment lưu phiếu rồi mất phản hồi. Tra lại hoặc gửi lại cùng thao tác trả đúng phiếu, cập nhật số đã hoàn và số tiền còn giữ một lần dù sự kiện đến lại.
- [x] Hai phiếu cùng dùng phần hạn mức cuối không thể làm tổng hoàn vượt hạn mức. Hai khoản thực trả độc lập cùng số tiền vẫn được ghi khi đủ hạn mức.
- [x] Booking không giữ khóa đơn khi gọi Payment. Nếu chưa rõ kết quả, xác minh trước khi tiếp tục. Không phát lệnh chuyển tiền hoặc tự hủy phiếu hợp lệ để xử lý lỗi kỹ thuật.
- [x] Thay thế phần đồng bộ trùng. Khi Booking tạm dừng, đồng bộ tiếp từ phiếu đã có, không tạo lại phiếu. Nếu hết lượt an toàn thì giữ tiến độ chờ can thiệp. Khi thành công, đối chiếu công nợ và lịch sử qua BFF.
- [x] Giả lập Media lỗi rồi phục hồi. Phiếu vẫn có hiệu lực, nhân viên đủ quyền bổ sung được chứng từ. Kiểm tra cả giao diện và đường tải trực tiếp để bảo đảm khách và người thiếu quyền không đọc được tệp.
