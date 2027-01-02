# 06: Email thanh toán và thay đổi đơn

**What to build:** Khách nhận đúng thư xác nhận thanh toán, nhắc thanh toán và thông tin thay đổi đơn còn hiệu lực.

**Blocked by:** 05

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 12, 13 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Kiểm thử qua API thay đổi đơn và ghi nhận thanh toán cho thấy mỗi yêu cầu hợp lệ tạo đúng thư, đúng người nhận và trạng thái.
- [x] Nếu khách đã trả tiền hoặc đơn đã hủy trong khi chờ, lệnh nhắc thanh toán được bỏ qua, kể cả khi phát lại.
- [x] Kiểm tra lại điều kiện qua Booking trước mỗi lần thử. Không dùng dữ liệu cũ khi chưa xác minh được. Trạng thái thư cũ không ghi đè yêu cầu mới.
