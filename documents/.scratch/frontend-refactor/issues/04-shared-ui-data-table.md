# 04: Chuẩn hóa Shared UI và DataTable

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Dùng lại thành phần giao diện chung trên các danh sách quản trị, giữ cấu hình cột và nghiệp vụ riêng của từng màn hình.

**Blocked by:** 02

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Phân biệt UI cơ bản, component tổng hợp và UI riêng của dashboard. Gom phần hiển thị, biến thể và class thực sự trùng nhau.
- [x] Kiểm tra một bảng phân trang phía máy chủ và một bảng phía trình duyệt. Tìm kiếm, lọc, đổi thứ tự, ẩn cột và phân trang cho đúng tập bản ghi.
- [x] Menu theo quyền, tooltip, chọn dòng, thao tác hàng loạt và xuất dữ liệu giữ đúng phạm vi. Kiểm thử bảng chung vẫn đạt.
