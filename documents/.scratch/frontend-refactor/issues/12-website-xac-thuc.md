# 12: Refactor Website và Xác thực

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Giữ hành trình từ trang công khai, tìm kiếm và xem tour tới đăng nhập, tài khoản và trợ lý AI trên máy tính và điện thoại.

**Blocked by:** 05

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Kiểm tra điều hướng hai ngôn ngữ, slug cũ và liên kết khi bản dịch chưa đăng theo ADR 0001.
- [x] Tìm kiếm, lọc, so sánh và xem chi tiết giữ đúng tour, chuyến và tham số điều hướng trên các kích thước màn hình.
- [x] Đăng nhập thành công quay về đúng nơi, đăng nhập lỗi giữ thông báo, đăng xuất bảo vệ trang tài khoản.
- [x] Trợ lý giữ ngữ cảnh hội thoại và mở đúng tour hoặc lựa chọn được đề xuất. Kiểm tra cả lỗi tải dữ liệu.
