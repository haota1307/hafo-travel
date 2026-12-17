# 12: Lịch khởi hành

**What to build:** Điều hành viên xem được từng chuyến đã tạo, sửa, đổi trạng thái hoặc xóa và đối chiếu kết quả khi thao tác hàng loạt. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 10

**Status:** resolved

- [x] Tạo chuyến, sửa thông tin chuyến, mở, đóng và xóa qua BFF. Mỗi chuyến có đúng mã và người thao tác. Phát lại cùng yêu cầu tạo không sinh thêm mục.
- [x] Đổi trạng thái 10 chuyến trong đó 3 chuyến đã đúng trạng thái. Có 7 mục với 7 mã sự kiện riêng và một mã xử lý. Xóa hàng loạt cũng chỉ ghi các chuyến thực sự bị xóa.
- [x] Lưu không đổi, yêu cầu bị từ chối hoặc giao dịch bị hoàn tác không sinh mục mới. Chi tiết chỉ có các trường thay đổi và giá trị an toàn.
- [x] Tìm theo mã xử lý và mã chuyến qua BFF và dashboard VI/EN. Đối chiếu số lượng, tên hành động, trạng thái trước và sau với kết quả nghiệp vụ.
