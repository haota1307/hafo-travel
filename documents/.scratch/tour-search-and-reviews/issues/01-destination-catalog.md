# 01: Quản lý danh mục điểm đến

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Nhân viên quản lý các điểm đến dùng chung trong tab **Điểm đến** của trang **Quản lý danh mục**. Bố cục tab và thao tác trên danh sách theo trang **Cài đặt website** và các bảng Dashboard hiện có.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 22 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 1 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Tài khoản có quyền tạo được điểm đến với tên VI và EN, ảnh đại diện, mô tả và trạng thái hoạt động. Tải lại trang vẫn thấy đúng dữ liệu.
- [x] Tìm theo tên, mở chi tiết, sửa thông tin và thay đổi trạng thái. Cùng một điểm đến giữ nguyên định danh qua các lần chỉnh sửa và ở cả hai ngôn ngữ.
- [x] Xóa một điểm đến chưa sử dụng rồi tìm lại. Điểm đó không còn trong kết quả. Trường hợp đã gắn với tour được nghiệm thu ở ticket 04.
- [x] Kiểm tra từng quyền xem, tạo, sửa và xóa bằng giao diện và yêu cầu trực tiếp qua BFF. Thao tác bị từ chối giữ nguyên dữ liệu.
