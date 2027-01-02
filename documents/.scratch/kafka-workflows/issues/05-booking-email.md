# 05: Gửi email xác nhận đặt tour qua Kafka

**What to build:** Người đặt tour nhận thư xác nhận và nhân viên theo dõi trạng thái gửi kể cả khi Notification gián đoạn.

**Blocked by:** None (can start immediately)

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 1, 3, 13, 14 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Booking ghi yêu cầu cùng giao dịch đặt tour. Lệnh email.send chỉ chứa mã yêu cầu, service nguồn, loại thư và mã tiến trình. Đơn không được lưu không phát sinh thư.
- [x] Trước mỗi lần gửi, Notification lấy nội dung và kiểm tra hiệu lực với Booking qua gRPC. Khi chưa kiểm tra được thì chờ thử lại trong hạn.
- [x] Notification lưu lịch sử bền vững, gửi qua Resend và trả email.delivery-result theo đúng yêu cầu. Chỉ hiển thị đã gửi khi nhà cung cấp xác nhận tiếp nhận.
- [x] Kiểm thử với nhà cung cấp giả lập và lệnh trùng cho thấy chỉ có một thư. Khi đã lưu thành công, phát lại chỉ trả kết quả. Thông điệp, DLQ và lỗi không chứa người nhận hay nội dung thư.
