# 01: Tra cứu Nhật ký hệ thống

**What to build:** Người có quyền xem Nhật ký hệ thống tra cứu chín thao tác vai trò và tài khoản hiện có, phân biệt người thực hiện với đối tượng bị tác động và tìm các mục liên quan bằng mã xử lý. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Giữ URL /dashboard/audit-logs, đổi tên trang và mô tả trong cả hai ngôn ngữ. Kiểm tra quyền UI:dashboard/audit-logs ở trang và audit.get_all ở API, kể cả trường hợp chỉ có một quyền.
- [x] Thử tạo, sửa, xóa vai trò và tạo, sửa, đổi vai trò, khóa, mở khóa, xóa tài khoản. Chi tiết thể hiện được thay đổi quyền, trạng thái và phân công hỗ trợ, không lộ dữ liệu liên hệ.
- [x] Khách hàng tự sửa hồ sơ có loại tác nhân khách hàng. Nhân viên sửa hồ sơ người khác hiện đúng người thao tác. Mục cũ thiếu loại tác nhân giữ tên và mã cũ, tìm được bằng bộ lọc Chưa phân loại dù vai trò đã đổi.
- [x] Lọc theo phân hệ, loại tác nhân, ngày và hành động, tìm theo tên, mã đối tượng hoặc mã xử lý. Qua BFF và dashboard VI/EN, kiểm tra kết quả, số lượng theo hành động và thứ tự trên nhiều trang.
- [x] Xem hoặc lọc nhật ký không phát sinh mục mới. Có thể nghiệm thu bằng luồng ghi hiện hành hoặc sự kiện đã lưu, độc lập với chuyển đổi Kafka.
