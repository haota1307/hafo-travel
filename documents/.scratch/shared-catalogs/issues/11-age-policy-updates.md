# 11: Cập nhật chính sách đã liên kết

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Nhân viên tra cứu các hành trình dùng một chính sách, xem chênh lệch mốc tuổi và áp dụng lại cho từng hành trình được phép sửa.

**Blocked by:** [10](10-tour-age-policy.md)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 6, 7, 9, 19, 21, 38 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 4, 7, 10, 12, 16, 18, 23, 25 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đếm hành trình còn liên kết kể cả hành trình đã tùy chỉnh, không tính cấu hình nhập riêng từ đầu. Chỉ trả chi tiết và đường dẫn trong phạm vi quyền xem, kể cả khi gọi trực tiếp qua HTTP.
- [x] Chỉnh riêng mốc của hành trình rồi sửa chính sách gốc. Hiển thị đồng thời Đã tùy chỉnh và Danh mục đã cập nhật. So sánh mốc đang áp dụng với mốc mới rồi hủy không làm đổi dữ liệu.
- [x] Áp dụng lại và lưu cho một hành trình cập nhật đúng hai mốc, giữ nguyên hành trình khác và đơn đã tạo. Kiểm tra nhật ký phân biệt lần sửa chính sách với lần áp dụng trên hành trình.
- [x] Ngừng sử dụng chính sách không phải mặc định giữ nguyên mốc và liên kết, có nhãn Đã ngừng sử dụng. Chặn áp dụng lại nhưng cho phép chỉnh riêng hoặc chuyển sang chính sách đang hoạt động. Kích hoạt lại cho phép chọn mới.
- [x] Xóa chính sách còn liên kết bị chặn kèm lý do. Sau khi chuyển hết liên kết, chỉ xóa được khi chính sách không phải mặc định.
