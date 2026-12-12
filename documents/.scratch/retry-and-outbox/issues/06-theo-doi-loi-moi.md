# 06: Theo dõi lời mời trên dashboard

**What to build:** Người quản lý nhìn thấy tiến trình gửi lời mời ngay trên danh sách tài khoản nội bộ và khách hàng, biết lúc nào có thể gửi lại mà không cần mở từng hồ sơ. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [05. Mời kích hoạt tài khoản](05-moi-kich-hoat-tai-khoan.md)

**Status:** resolved

- [x] Với tài khoản chưa kích hoạt có lời mời, hiển thị Đang gửi, Đã gửi hoặc Gửi thất bại theo kết quả mới nhất. Ẩn trạng thái lời mời khi đã kích hoạt. Phân biệt trạng thái thư với trạng thái kích hoạt tài khoản.
- [x] Giữ quyền gửi lại hiện có. Không cho gửi lại khi thư còn chờ hoặc chưa đủ 60 giây. Khi gửi lại thành công, giao diện theo dõi yêu cầu mới và bỏ qua phản hồi cũ đến muộn.
- [x] TanStack Query chỉ tải lại khi tab hoạt động và trang đang xem còn lời mời đang gửi. Mỗi 5 giây chỉ có một lần gọi danh sách theo đúng trang và bộ lọc, dù có nhiều thư chờ.
- [x] Chuyển tab thì tạm dừng, quay lại thì chỉ tiếp tục nếu còn thư chờ. Đổi trang hoặc lọc sang danh sách không còn thư chờ thì dừng. Tài khoản chưa kích hoạt có thư đã gửi không tự kích hoạt việc tải lại.
- [x] Kiểm thử giao diện cả hai danh sách với nhiều trạng thái, đếm số request theo thời gian, đổi bộ lọc, đổi tab và kích hoạt tài khoản. Đối chiếu với trạng thái qua API danh sách.
