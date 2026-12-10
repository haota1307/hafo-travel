# 02: Biên tập và đăng một trang VI

**What to build:** Từ Bản nháp VI, người biên tập mở builder theo mẫu Hành trình, sửa một khối văn bản, xem trước và đăng trang tạo thêm tại URL công khai. [Spec Nội dung website](../../../documents/specs/website-content.md)

**Blocked by:** [01 · Tạo Trang nội dung và mở Bản nháp VI](01-create-website-content-draft.md)

**Status:** resolved

- [x] Nội dung sửa trên canvas tự lưu. Tải lại builder thấy bản vừa lưu. Xem trước desktop và mobile đều hiển thị nội dung đang soạn.
- [x] Slug mặc định lấy từ tiêu đề. Sau khi đăng VI, URL `/vi/pages/{slug}` trả đúng nội dung đã đăng. URL của bản chưa đăng trả `404`.
- [x] Sửa nháp VI của trang đã đăng giữ bản công khai hiện thời cho đến lần đăng tiếp theo.
- [x] Quyền Sửa cho phép lưu nháp và quyền Đăng cho phép đăng. Quyền xuất hiện trong ma trận vai trò, được cấp cho quản trị viên hiện tại khi nâng cấp và được BFF kiểm tra khi gọi trực tiếp.
