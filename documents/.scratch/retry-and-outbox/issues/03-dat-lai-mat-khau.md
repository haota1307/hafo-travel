# 03: Gửi email đặt lại mật khẩu

**What to build:** Người quên mật khẩu có thể tiếp tục đặt lại mật khẩu sau khi dịch vụ gửi thư gián đoạn. Thư cũ ngừng được gửi khi mật khẩu đã thay đổi. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [02. Xác thực đăng ký qua Email Outbox](02-xac-thuc-dang-ky.md)

**Status:** resolved

- [x] Yêu cầu đủ điều kiện được lưu để gửi nền theo chính sách email của 02. Giao diện công khai tiếp tục phản hồi chung cả khi không có tài khoản đủ điều kiện.
- [x] Kiểm tra lại trước mỗi lần gửi và khi dùng liên kết. Hủy thư cũ khi tài khoản đã khóa, đã xóa, mật khẩu đã đổi hoặc có yêu cầu mới hơn. Dừng gửi khi liên kết hết hạn.
- [x] Gửi lại chủ động tuân thủ mốc 60 giây và trạng thái yêu cầu. Chỉ liên kết mới nhất còn hiệu lực, tối đa 30 phút từ lần gửi đầu. Sau khi đặt mật khẩu thành công không thể dùng lại liên kết.
- [x] Kiểm thử HTTP yêu cầu đặt lại, gửi lại và đổi mật khẩu. Mô phỏng Notification gián đoạn, đổi mật khẩu trong khi chờ thử lại và phản hồi cũ đến muộn. Xác nhận không có lượt gửi không còn hợp lệ.
