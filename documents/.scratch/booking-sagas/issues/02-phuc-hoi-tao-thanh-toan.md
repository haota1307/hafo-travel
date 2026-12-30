# 02: Phục hồi và thử lại khi tạo thanh toán

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Khi Payment gián đoạn, khách vẫn theo dõi được đơn và chủ động thử lại. Booking tiếp tục đúng bước trong thời gian còn giữ chỗ, kể cả khi đổi worker.

**Blocked by:** 01

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 2, 4, 38 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 2, 26, 28, 29 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Mô phỏng Payment ngừng 10 phút trong hạn giữ chỗ 30 phút. Trang hiển thị Đang tạo thanh toán, mã đơn, hạn gốc và thao tác thử lại. Sau phục hồi, khách và worker cùng thử vẫn chỉ nhận một yêu cầu thanh toán.
- [x] Với lỗi tạm thời chắc chắn chưa thực hiện, chỉ Saga tự thử lại với khoảng chờ tăng dần, tối đa 60 giây giữa hai lần. Dừng tạo yêu cầu khi đơn mất hiệu lực hoặc hết hạn giữ chỗ.
- [x] Cho Payment ghi thành công rồi ngắt phản hồi. Qua BFF, xác minh Booking tra lại yêu cầu trước khi thử tiếp. Khi chưa đủ căn cứ, không tạo thêm khoản thu hoặc tự bù.
- [x] Cho worker mất quyền xử lý khi đang gọi Payment. Kết quả muộn không ghi đè kết quả đã được worker khác xác nhận. Sau restart, hạn giữ chỗ và các bước đã xong giữ nguyên.
- [x] Giới hạn mỗi lần gọi gRPC mặc định 10 giây và quyền xử lý của worker 30 giây. Đổi cấu hình thử nghiệm không làm thay đổi hạn nghiệp vụ hay giữ khóa đơn khi chờ Payment.
