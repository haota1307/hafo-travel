# 01: Phân quyền theo từng loại danh mục

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Quản trị viên phân công theo từng loại danh mục. Nhân viên vào thẳng trang được phép xem kể cả khi không có quyền xem Điểm đến.

**Blocked by:** None (can start immediately)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 1, 34, 35, 36, 37 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 5, 6, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Bảng Phân quyền giữ bốn cột Xem, Tạo, Sửa, Xóa và hiển thị ba dòng ngang hàng với các trang tài khoản trong nhóm Quản trị. Cấp và thu hồi quyền thao tác theo quy tắc hiện có, độc lập giữa các loại.
- [x] Đăng nhập lần lượt với quyền chỉ xem Điểm tập trung, chỉ xem Chính sách độ tuổi và xem nhiều loại. Menu Quản lý danh mục mở rộng như Tài khoản và chỉ hiện các trang được cấp quyền. Đường dẫn cũ mở trang đầu tiên có quyền theo thứ tự Điểm đến, Điểm tập trung, Chính sách độ tuổi.
- [x] Không có quyền xem loại nào thì không thấy mục quản trị và không truy cập được dữ liệu quản trị bằng đường dẫn trực tiếp. Quyền chọn dữ liệu khi làm nghiệp vụ không tự cấp quyền quản trị.
- [x] Đọc lại các vai trò cũ sau chuyển đổi. Quyền Điểm đến giữ nguyên, không phát sinh quyền cho hai loại mới.
- [x] Kiểm tra bằng trình duyệt và HTTP với quyền một phần. Người chỉ xem không thể ghi và quyền sửa loại này không cho phép sửa loại khác. Kiểm tra cấu hình quyền Dashboard hiện có vẫn đạt.
