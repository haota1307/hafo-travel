# 09: Chính sách độ tuổi mặc định

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Nhân viên có quyền sửa chính sách độ tuổi chọn một chính sách đang hoạt động làm mặc định toàn hệ thống.

**Blocked by:** [08](08-age-policy-catalog.md)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 26, 27, 34, 38 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 10, 16, 18, 19, 20 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Ban đầu có đúng một mặc định là Tiêu chuẩn với mốc 2 và 12. Mở lại danh sách nhận biết được chính sách đang làm mặc định.
- [x] Người có quyền Sửa chọn ô ở cột Mặc định ngay trong bảng để đổi chính sách. Người chỉ xem thấy các ô bị khóa và bị từ chối khi gọi trực tiếp qua HTTP.
- [x] Trước khi đổi, giải thích chính sách sẽ được chọn sẵn cho hành trình tạo mới. Hủy xác nhận giữ nguyên chính sách cũ. Xác nhận xong, đọc lại thấy đúng một mặc định đang hoạt động.
- [x] Chặn chọn mục đã ngừng sử dụng và chặn xóa hoặc ngừng sử dụng mặc định hiện tại. Sau khi chọn mục thay thế vẫn áp dụng điều kiện không còn tham chiếu khi xóa.
- [x] Nhật ký lần đổi mặc định ghi nhận người thao tác, thời gian, chính sách trước và sau khi đổi.
