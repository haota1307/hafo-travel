# 08: Quản lý danh mục Chính sách độ tuổi

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Nhân viên quản lý các chính sách có tên nội bộ và hai mốc tuổi để phân nhóm em bé, trẻ em và người lớn.

**Blocked by:** [01](01-catalog-permissions.md)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 2, 5, 6, 9, 24, 25, 34, 38 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 5, 7, 17, 18, 19, 22 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Trang Chính sách độ tuổi cho phép tìm theo tên, lọc trạng thái, xem, thêm và sửa. Dùng khung bên phải trên máy tính và toàn màn hình trên điện thoại, đóng ngay khi chưa lưu. Hai ô tuổi dùng kiểu nhập số nguyên không có nút tăng giảm.
- [x] Lưu tên nội bộ và hai mốc tuổi nguyên dương theo thứ tự tăng dần. Từ chối thiếu mốc, hai mốc bằng nhau hoặc đảo thứ tự. Không yêu cầu bản dịch tên hoặc nhập giá theo nhóm.
- [x] Khi thêm hoặc sửa, chặn tên trùng sau khi bỏ qua hoa thường và khoảng trắng thừa. Nếu khác tên nhưng cùng cặp mốc, hiển thị cảnh báo và cho phép tiếp tục lưu.
- [x] Người có quyền có thể ngừng sử dụng, kích hoạt lại và xóa chính sách chưa dùng. Kiểm tra quyền từng thao tác qua HTTP, gồm phiên chỉ xem và phiên chỉ được sửa điểm tập trung.
- [x] Đọc lại danh mục và nhật ký sau khi thêm, sửa, đổi trạng thái và xóa để đối chiếu tác nhân, thời gian và giá trị trước, sau.
