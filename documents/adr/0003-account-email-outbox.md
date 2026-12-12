# Identity lưu yêu cầu gửi email tài khoản trước khi phản hồi

Nếu Identity dừng sau khi tạo tài khoản nhưng trước khi gọi Notification, tài khoản vẫn tồn tại và lời mời có thể bị mất. Identity sẽ ghi yêu cầu gửi lời mời vào Email Outbox trong cùng giao dịch tạo tài khoản nội bộ hoặc khách hàng. Gửi lại lời mời, xác thực đăng ký, đặt lại mật khẩu và xác nhận đăng nhập Google cũng dùng Email Outbox để tiếp tục xử lý khi Notification tạm ngừng hoạt động.

Sau khi lưu thành công, Identity có thể phản hồi ngay và chuyển việc gửi thư qua Notification sang xử lý nền. [Trạng thái gửi email](../GLOSSARY.md#email-tài-khoản) gồm `pending`, `sent` và `failed`. Chỉ ghi nhận `sent` khi nhà cung cấp xác nhận tiếp nhận thư.

Nhà cung cấp có thể đã nhận thư dù Identity mất phản hồi. Các lần thử tự động dùng cùng khóa chống trùng và cùng nội dung. Khi người dùng được phép gửi lại, Identity tạo yêu cầu mới, vô hiệu hóa liên kết trước và chỉ dùng kết quả của yêu cầu mới nhất để cập nhật trạng thái lời mời.

Các tác vụ gửi email và chuyển nhật ký chạy nền trong Identity để tiếp tục sử dụng hạ tầng sẵn có của Audit Outbox. Phần dùng chung trong `server/libs` đảm nhiệm lập lịch, khóa xử lý có thời hạn, tăng dần thời gian chờ có độ lệch ngẫu nhiên và quản lý lỗi. Khi chạy nhiều bản Identity, chỉ tiến trình đang giữ khóa hợp lệ mới được cập nhật kết quả xử lý mục đó.

Identity sở hữu hai collection `email_outbox` và `audit_outbox` cùng nghiệp vụ chuyển từng loại dữ liệu. Mỗi loại có [chính sách thử lại và lưu trữ](../specs/retry-and-outbox.md) riêng vì liên kết trong email có thời hạn, còn sự kiện nhật ký vẫn cần được chuyển sau khi Audit hoạt động trở lại. Trạng thái lời mời mới nhất của tài khoản chưa kích hoạt được lưu độc lập để vẫn hiển thị sau khi dọn Email Outbox.
