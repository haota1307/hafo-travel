# 10: Refactor Tài khoản và Phân quyền

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Thống nhất danh sách và biểu mẫu tài khoản, vai trò và khách hàng, giữ quyền truy cập từng trang và thao tác.

**Blocked by:** 04, 05

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Kiểm tra truy cập trực tiếp, menu và thao tác với người có đủ quyền, quyền một phần và người bị từ chối.
- [x] Bảng phân quyền giữ bốn cột Xem, Tạo, Sửa, Xóa. Cấp và thu hồi đúng nhóm, bảo toàn mã cũ ngoài danh mục.
- [x] Lưu tài khoản, vai trò hoặc khách hàng cập nhật dữ liệu phụ thuộc. Lỗi giữ form và không hiển thị thay đổi như đã lưu.
