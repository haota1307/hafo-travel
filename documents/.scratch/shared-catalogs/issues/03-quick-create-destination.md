# 03: Tạo nhanh Điểm đến từ hành trình

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Nhân viên đang tạo hoặc sửa hành trình có thể bổ sung điểm đến còn thiếu ngay trong bộ chọn mà không mất nội dung đang nhập.

**Blocked by:** None (can start immediately)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 5, 10, 11, 36 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 21, 22 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Ô chọn điểm đến có ô tìm kiếm trong danh sách. Khi không có kết quả cho tên đã nhập, người có quyền tạo thấy đề nghị thêm điểm đến. Biểu mẫu mở với tên được điền sẵn và kiểm tra dữ liệu VI/EN như trong danh mục.
- [x] Tạo thành công tự chọn điểm mới, giữ các điểm đã chọn cùng thứ tự, nhãn tùy chỉnh và các trường đang nhập. Lưu rồi mở lại hành trình thấy đúng liên kết, điểm mới cũng có trong danh mục.
- [x] Thử hủy khi còn thay đổi và thử lưu dữ liệu không hợp lệ. Giữ nguyên biểu mẫu hành trình và không thêm lựa chọn chưa tạo thành công.
- [x] Người chỉ được chọn điểm có sẵn vẫn dùng được bộ chọn, không thấy nút thêm. Gọi trực tiếp thao tác tạo khi thiếu quyền bị từ chối và không tạo bản ghi.
