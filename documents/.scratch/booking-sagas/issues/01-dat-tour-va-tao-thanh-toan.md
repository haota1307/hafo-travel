# 01: Tích hợp Saga đặt tour và tạo thanh toán

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Khách gửi lựa chọn thanh toán cùng yêu cầu đặt tour và nhận mã đơn sau khi giữ chỗ. Booking dùng BookingCheckoutSaga để tạo yêu cầu thanh toán ngay cả khi khách đóng trang.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 1, 2, 3, 7, 38 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 1, 3, 4, 25 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Qua HTTP của BFF, khách chọn cọc 30% hoặc trả toàn bộ. Booking giữ chỗ, chốt giá và lưu lần chạy trong cùng giao dịch PostgreSQL. Nếu giao dịch bị hủy, không còn đơn, chỗ hay lệnh thu phát sinh.
- [x] Đóng trình duyệt ngay sau khi nhận mã đơn rồi mở lại. Khách thấy đúng đơn, hạn ban đầu và QR của khoản đã chọn. Bỏ lời gọi tự tạo thanh toán thứ hai từ frontend.
- [x] Gửi lại cùng thao tác với cùng tài khoản và nội dung trả về kết quả cũ. Thay nội dung với cùng khóa bị từ chối. Không phát sinh thêm đơn, chỗ hoặc khoản cần thu.
- [x] Đơn miễn phí đủ điều kiện được xác nhận ngay, không tạo QR. Đơn nhân viên tạo hộ giữ mức thu và thời hạn đã thỏa thuận.
- [x] Dừng Booking ngay sau khi ghi đơn rồi khởi động lại. Worker tiếp tục từ tiến độ đã lưu. Đơn vẫn đọc và cập nhật được theo quyền trong khi chờ Payment trả lời.
