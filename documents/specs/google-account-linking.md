# Liên kết tài khoản Google

## Mục tiêu và phạm vi

Người dùng đăng nhập bằng Google vào hồ sơ cùng email, kể cả khi chưa đặt mật khẩu hoặc chưa xác nhận email trong hệ thống.

## Hành vi mong muốn

- Sau khi xác minh quyền sở hữu email, Identity liên kết Google, ghi nhận thời điểm xác minh và xóa thông tin lời mời cũ trong cùng lần cập nhật.
- Giữ hồ sơ, vai trò và mật khẩu hiện có. Giữ bước xác nhận qua email cho địa chỉ bên thứ ba mà Google không quản lý.

## Quyền và contract liên quan

Giữ nguyên API đăng nhập, quyền truy cập và cách xác minh token Google.

## Tiêu chí nghiệm thu

- [ ] Gmail đã được Google xác minh đăng nhập được vào hồ sơ cùng email chưa có mật khẩu và không cần dùng lời mời.
- [ ] Tài khoản có mật khẩu vẫn đăng nhập được bằng mật khẩu sau khi liên kết.
- [ ] Tài khoản bị khóa, đã xóa hoặc đã gắn với Google khác không bị liên kết lại.
