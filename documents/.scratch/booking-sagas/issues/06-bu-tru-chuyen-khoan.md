# 06: Bù trừ giao dịch chuyển khoản không hợp lệ

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Khi Booking không thể nhận khoản tiền đã ghép, Payment giữ dấu vết tiền thực nhận và chuyển giao dịch sang Cần đối soát. Khách biết cần liên hệ hỗ trợ.

**Blocked by:** 03, 05

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 10, 11, 12, 13 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 6, 10, 11, 12, 28, 29 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Giả lập ngân hàng ghi nhận lúc 10:29:59, đơn hết hạn và đã trả chỗ lúc 10:30, kết quả đến lúc 10:30:03. Không lấy lại chỗ hoặc tự hoàn tiền. Nhân viên tra được giao dịch thực nhận.
- [x] Với chuyển sau hạn, sau hủy hoặc sai số tiền, giữ giao dịch cần đối soát. Khi đã ghép nhầm, gỡ đúng liên kết và đồng bộ lại kết quả hai bên. Áp dụng lại lệnh bù không làm thay đổi khoản khác.
- [x] Cho hai mã của cùng khoản đều nhận tiền và thử mã cọc cũ sau khi đổi sang trả toàn bộ. Đối chiếu qua BFF thấy chỉ khoản hợp lệ được tính, khoản còn lại được giữ để kiểm tra.
- [x] Khách thấy Giao dịch cần kiểm tra khi xác định được đơn. Chỉ kết thúc xử lý ngoại lệ sau khi đồng bộ và lưu yêu cầu báo nhân viên. Việc nhân viên đối soát diễn ra riêng.
- [x] Xác minh kết quả chưa rõ trước khi bù. Với từ chối dứt khoát, chỉ bù bước an toàn theo thứ tự ngược. Bước bù lỗi dừng sau tối đa 5 lần tính cả lần đầu và giữ tiến độ để can thiệp.
