# 05: Mời kích hoạt tài khoản

**What to build:** Quản trị viên tạo tài khoản nội bộ hoặc khách hàng mà vẫn giữ được lời mời khi dịch vụ gửi thư gián đoạn. Người có quyền có thể gửi lại và người nhận kích hoạt bằng liên kết mới nhất. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [02. Xác thực đăng ký qua Email Outbox](02-xac-thuc-dang-ky.md)

**Status:** resolved

- [x] Tạo tài khoản có lời mời, sự kiện Audit và yêu cầu gửi email trong cùng giao dịch MongoDB. Nếu giao dịch bị hủy thì cả ba đều không được tạo. Khởi động lại Identity ngay sau khi lưu vẫn chuyển được cả thư lẫn nhật ký.
- [x] Kết quả tạo, gửi lại và danh sách tài khoản thống nhất ba trạng thái lời mời pending, sent, failed. Hiển thị phản hồi phù hợp sau thao tác. Lưu trạng thái mới nhất của tài khoản chưa kích hoạt độc lập với Email Outbox.
- [x] Tôn trọng quyền xem và gửi lại của từng loại tài khoản. Chỉ cho gửi lại sau ít nhất 60 giây từ khi tiếp nhận yêu cầu trước và khi thư đã gửi hoặc gửi thất bại. Không cho gửi lại khi còn chờ.
- [x] Áp dụng chính sách gửi của 02. Khi chấp nhận yêu cầu mới, liên kết trước mất hiệu lực ngay. Phản hồi muộn không thay đổi trạng thái của lời mời mới. Liên kết mới nhất chỉ dùng được một lần và đúng loại tài khoản.
- [x] Kiểm tra trước mỗi lần gửi. Hủy lời mời còn chờ nếu đã kích hoạt, khóa, xóa hoặc bị thay thế. Không gửi tiếp khi liên kết đã hết hạn.
- [x] Kiểm thử HTTP tạo, gửi lại và kích hoạt cho cả hai loại tài khoản. Kiểm thử tích hợp mất phản hồi, hủy giao dịch và khởi động lại. Xác nhận thao tác gửi lại không tạo thêm tài khoản.
