# 01: Tạo Trang nội dung và mở Bản nháp VI

**What to build:** Dùng dữ liệu thật cho danh sách Nội dung website. Người biên tập nhập tên tiếng Việt để tạo Trang nội dung, thấy trang vừa tạo trong danh sách và mở được Bản nháp VI. [Spec Nội dung website](../../../documents/specs/website-content.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Một lần tạo từ tên VI sinh đúng một Trang nội dung và một Bản nháp VI. Sau khi tải lại dashboard, danh sách vẫn hiển thị trang và mở đúng bản nháp.
- [x] Người có quyền Xem mở được danh sách và chi tiết. Người có quyền Tạo thấy thao tác tạo. BFF từ chối yêu cầu ngoài quyền tương ứng.
- [x] Quản trị viên hiện tại được cấp quyền Xem và Tạo khi nâng cấp. Dữ liệu Trang nội dung và bản dịch do mô-đun Nội dung website trong Identity sở hữu theo ADR của spec.
