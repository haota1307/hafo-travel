# 07: Cài đặt website

**What to build:** Người quản lý tra được ai đã cập nhật cài đặt website, thời điểm và tên những trường đã thay đổi. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 01, 02

**Status:** resolved

- [x] Thử sửa nhận diện, liên hệ và SEO qua BFF. Mỗi lần lưu có thay đổi tạo một mục cài đặt đúng người thực hiện và mã xử lý, kể cả khi sửa nhiều trường.
- [x] Chỉ liệt kê các trường thực sự đổi. Thông tin liên hệ chỉ có dấu hiệu thay đổi. Không đưa giá trị riêng tư hay toàn bộ cấu hình vào mục chờ, thông điệp hoặc kết quả đọc.
- [x] Lưu lại cùng dữ liệu, thao tác không đủ quyền và giao dịch hoàn tác không có mục mới.
- [x] Lọc theo phân hệ, tìm bằng mã và xem chi tiết VI/EN qua dashboard. Kết quả khớp với các trường vừa cập nhật.
