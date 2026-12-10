# 07: Phân công và hoàn thiện danh sách quản trị

**What to build:** Người quản lý nội dung theo dõi danh mục và phân công Người phụ trách. Bảng dùng toolbar, bộ lọc và phân trang dùng chung của dashboard. [Spec Nội dung website](../../../documents/specs/website-content.md)

**Blocked by:** [03 · Biên tập và đăng độc lập VI/EN](03-edit-and-publish-locales-independently.md)

**Status:** resolved

- [x] Người có quyền Sửa chọn một tài khoản nội bộ đang hoạt động làm Người phụ trách của cả trang hoặc bỏ phân công. Giá trị xuất hiện đúng khi mở lại. BFF từ chối tài khoản ngoài điều kiện và thao tác ngoài quyền.
- [x] Tìm theo tên hoặc đường dẫn. Lọc theo Người phụ trách và kết hợp riêng hai bộ lọc trạng thái VI/EN. Một bản VI đang công khai với nháp mới vẫn khớp bộ lọc **VI đã đăng**.
- [x] Sắp xếp theo tên, đường dẫn, Người phụ trách và trạng thái VI/EN trên toàn bộ kết quả lọc trước khi phân trang.
- [x] Cho đổi số dòng mỗi trang, chọn cột ở menu **Hiển thị** và xuất CSV đúng các dòng được chọn bằng checkbox. Menu từng dòng mở đúng chế độ xem hoặc sửa theo quyền.
