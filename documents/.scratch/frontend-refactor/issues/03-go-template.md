# 03: Xóa Template

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Gỡ giao diện mẫu và các tài nguyên chỉ phục vụ demo, giữ nguyên các trang sản phẩm.

**Blocked by:** 02

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Cả hai ngôn ngữ và các trang con không còn phục vụ demo. Liên kết nội bộ và hướng dẫn sử dụng không còn trỏ đến demo.
- [x] Loại bỏ mã, bản dịch, CSS, asset, cấu hình, dependency và test chỉ dành cho demo. Đồng bộ lockfile và script, giữ phiên bản thư viện còn dùng.
- [x] Kiểm thử bảng dùng chung vẫn chạy và kiểm tra sắp xếp, lọc, phân trang, chọn dòng. Production build không còn phụ thuộc demo.
