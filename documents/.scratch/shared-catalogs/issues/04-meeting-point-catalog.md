# 04: Quản lý danh mục Điểm tập trung

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Nhân viên quản lý các địa điểm hẹn dùng chung và có thể tìm lại một địa điểm theo tên hoặc địa chỉ.

**Blocked by:** [01](01-catalog-permissions.md)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 2, 3, 4, 5, 6, 9, 13, 14, 15, 34, 38 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 5, 7, 8, 17, 18, 22 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Tab Điểm tập trung cho phép tìm theo tên hoặc địa chỉ, lọc trạng thái, xem, thêm, sửa, ngừng sử dụng, kích hoạt lại và xóa mục chưa dùng. Kiểm tra đúng quyền từng thao tác trên giao diện và HTTP.
- [x] Lưu tên và hướng dẫn bằng tiếng Việt, có thể bổ sung tiếng Anh trong cùng biểu mẫu. Hai ngôn ngữ dùng chung địa chỉ và liên kết Google Maps. Ngày giờ hẹn, điện thoại và lưu ý riêng không thuộc danh mục.
- [x] Đọc lại sau khi lưu để kiểm tra dữ liệu hai ngôn ngữ. Biểu mẫu mở bên phải trên máy tính, toàn màn hình trên điện thoại. Trên trang Điểm tập trung, đóng hoặc hủy chỉnh sửa bỏ ngay thay đổi chưa lưu mà không hỏi xác nhận.
- [x] Khi thêm hoặc sửa, chặn trùng đồng thời tên và địa chỉ sau khi bỏ qua hoa thường và khoảng trắng thừa. Cùng tên nhưng khác địa chỉ vẫn lưu được. Lỗi không làm đổi dữ liệu cũ.
- [x] Kiểm tra nhật ký thêm, sửa, đổi trạng thái và xóa có người thực hiện, thời gian và giá trị trước, sau tương ứng.
