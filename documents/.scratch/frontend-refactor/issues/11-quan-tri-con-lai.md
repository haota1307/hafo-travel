# 11: Refactor các phân hệ quản trị còn lại

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Rà soát các màn hình quản trị còn lại, tái sử dụng UI và logic trùng lặp nhưng giữ bố cục và thao tác riêng.

**Blocked by:** 04, 05, 06

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Tổng quan giữ đúng số liệu theo kỳ và quyền. Tư vấn và đánh giá giữ tìm kiếm, lọc, cập nhật trạng thái và xử lý lỗi.
- [x] Thông báo, Nhật ký hệ thống và theo dõi saga mở đúng bản ghi, giữ trạng thái và phạm vi truy cập.
- [x] Nội dung website, thư viện ảnh, tri thức và cài đặt giữ thao tác biên tập, chọn tài nguyên, xem trước và lưu theo chức năng hiện có.
- [x] Ghi kết quả kiểm tra từng nhóm, gồm trạng thái tải, rỗng và lỗi khi áp dụng. Không ép màn hình đặc thù vào một mẫu CRUD chung.
