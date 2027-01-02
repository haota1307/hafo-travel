# 08: Email tài khoản qua Kafka

**What to build:** Identity giữ quyền quyết định hiệu lực liên kết. Notification chuyển lời mời kích hoạt, xác thực đăng ký, đặt lại mật khẩu và xác nhận đăng nhập Google.

**Blocked by:** 05

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 9, 10, 11, 12, 14 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Kiểm thử cả bốn loại thư. Quá 15 phút kể từ tiếp nhận mà chưa bắt đầu gửi thì thất bại, kể cả khi chờ Kafka. Lệnh muộn không gửi thư.
- [x] Liên kết có hiệu lực 30 phút từ lần gửi đầu. Tối đa 6 lần gửi cùng khóa, nội dung và liên kết. Thử lại sau 5, 15, 30, 60, 180 giây với độ lệch hiện hành. Lỗi vĩnh viễn dừng ngay.
- [x] Chỉ gửi lại khi đã qua ít nhất 60 giây và yêu cầu cũ đã gửi hoặc thất bại. Khóa mới vô hiệu hóa liên kết cũ. Phản hồi muộn không ghi đè trạng thái mới.
- [x] Kiểm tra trước mỗi lần gửi. Bỏ thư mất hiệu lực khi tài khoản đã kích hoạt, bị khóa, bị xóa hoặc mật khẩu đã đổi theo từng mục đích.
- [x] Kiểm thử dữ liệu lệnh, kết quả, lỗi và DLQ xác nhận không lộ token, liên kết, người nhận hoặc nội dung thư.
