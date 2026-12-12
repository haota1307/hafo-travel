# 02: Xác thực đăng ký qua Email Outbox

**What to build:** Người đăng ký nhận được thư xác thực sau khi dịch vụ gửi thư phục hồi. Luồng đăng ký đưa Email Outbox vào hoạt động và cung cấp cơ chế gửi nền, gửi lại và quản lý hiệu lực cho các loại email tài khoản. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [01. Khôi phục gửi nhật ký Audit](01-khoi-phuc-gui-nhat-ky-audit.md)

**Status:** resolved

- [x] Identity lưu yêu cầu hợp lệ vào Email Outbox riêng rồi phản hồi ngay, kể cả khi Notification tạm dừng. Trang đăng ký giữ thông báo chung. Khởi động lại Identity vẫn tiếp tục được yêu cầu đã lưu.
- [x] Áp dụng cơ chế điều phối của 01 cho email. Khi lỗi tạm thời, gửi tối đa 6 lần gồm lần đầu và 5 lượt thử lại sau khoảng 5, 15, 30, 60 và 180 giây, có độ lệch ngẫu nhiên. Lỗi dữ liệu hoặc cấu hình xác định là vĩnh viễn dừng ngay.
- [x] Sau hơn 15 phút chưa bắt đầu gửi, ghi nhận thất bại. Tạo liên kết có hiệu lực 30 phút từ lần gửi đầu. Mọi lần thử tự động dùng cùng nội dung, liên kết và khóa chống trùng đến tận nhà cung cấp. Dừng gửi khi liên kết hết hạn. Chuyển sang thất bại khi hết lượt thử hoặc gặp lỗi vĩnh viễn.
- [x] Chỉ xác nhận Đã gửi khi nhà cung cấp tiếp nhận. Thư đang chờ không cho gửi lại kể cả sau 60 giây. Khi đã gửi hoặc thất bại, cho gửi lại sau ít nhất 60 giây từ lúc tiếp nhận yêu cầu trước cho cùng người nhận và mục đích.
- [x] Yêu cầu mới được chấp nhận có khóa mới và vô hiệu hóa ngay liên kết trước. Bỏ qua lượt gửi cũ đã bị thay thế và phản hồi đến muộn. Kiểm tra lại điều kiện trước mỗi lượt gửi. Không gửi thư xác thực đăng ký khi tài khoản đã tồn tại.
- [x] Ghi log có cấu trúc cho từng lần thất bại, cảnh báo khi hết lượt thử. Loại bỏ token và liên kết khi không còn cần gửi.
- [x] Kiểm thử HTTP từ đăng ký đến xác thực thành công. Dùng đồng hồ kiểm thử và mô phỏng nhà cung cấp nhận thư nhưng mất phản hồi, lỗi tạm thời, lỗi vĩnh viễn, tiến trình dừng và gửi lại chủ động.
