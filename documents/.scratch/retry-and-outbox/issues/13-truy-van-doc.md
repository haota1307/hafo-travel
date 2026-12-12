# 13: Thử lại truy vấn đọc

**What to build:** Người dùng có thể xem danh sách, chi tiết và dữ liệu công khai khi kết nối gián đoạn ngắn. Luồng đọc dùng chung chính sách giới hạn số lần thử và thời gian còn lại của yêu cầu. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Với lỗi tạm thời, giao diện tự thử lại API đọc thông thường tối đa một lần. Nếu giao diện không thử lại, BFF có thể thử lại lệnh gRPC đọc tối đa một lần. Giới hạn tính sau lượt gọi đầu tiên.
- [x] Chỉ một tầng tự thử lại cho cùng thao tác. Khi giao cho service tra cứu service khác, giới hạn tối đa hai lần thử lại và không nhân số lượt qua các tầng phía trên. Dừng khi hết thời gian còn lại hoặc yêu cầu bị hủy.
- [x] Giữ cơ chế khôi phục phiên hiện có và quyền truy cập. Không lặp tự động lỗi dữ liệu, lỗi quyền, đăng nhập, xoay refresh token hoặc lệnh ghi chưa được bảo vệ. Khi hết lượt, vẫn hiển thị lỗi và hỗ trợ thử lại thủ công theo luồng hiện có.
- [x] Kiểm thử qua BFF và giao diện một danh sách quản trị, một chi tiết và một truy vấn công khai. Mô phỏng phục hồi ngay, lỗi kéo dài, hết thời gian và mất quyền. Đếm số lượt thực tế tại dịch vụ đích để chứng minh chỉ một tầng tự thử lại.
