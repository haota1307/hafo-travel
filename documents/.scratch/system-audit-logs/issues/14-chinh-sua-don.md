# 14: Chỉnh sửa đơn đặt tour

**What to build:** Điều hành viên tra cứu các lần chỉnh sửa đơn bằng mã đơn được giữ nguyên sau khi đổi chuyến, không cần mở dữ liệu cá nhân trong Nhật ký hệ thống. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 13

**Status:** resolved

- [x] Thử từng thao tác qua BFF gồm sửa người đặt tour, cập nhật hành khách, đổi số khách, điều chỉnh giá và đổi chuyến. Mỗi lần thay đổi thực tế ghi đúng người thao tác, mã đơn và trường đã đổi.
- [x] Đổi chuyến thành công vẫn tra được cả mục trước và sau theo cùng mã đơn. Đổi chuyến bị từ chối, sửa không đổi hoặc hoàn tác không có mục chỉnh sửa thành công.
- [x] Không sao chép thông tin liên hệ, dữ liệu hành khách, ghi chú tự do hay toàn bộ lịch sử riêng. Thông tin riêng tư chỉ ghi dấu hiệu thay đổi.
- [x] Đối chiếu kết quả qua BFF và chi tiết VI/EN với từng lần cập nhật. Tab Lịch sử của đơn vẫn thể hiện thay đổi theo hành vi hiện có.
