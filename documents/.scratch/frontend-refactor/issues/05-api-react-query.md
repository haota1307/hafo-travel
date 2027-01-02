# 05: Chuẩn hóa API và React Query

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Giúp màn hình đọc đúng dữ liệu và cập nhật sau khi lưu, tránh xử lý yêu cầu hoặc lỗi lặp lại ở nhiều tầng.

**Blocked by:** None (can start immediately)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Rà soát luồng từ màn hình qua hook, API feature và HTTP client tới BFF. Giữ method, payload, xác thực, tín hiệu hủy và kiểm tra phản hồi bằng schema.
- [x] Đổi người dùng, bộ lọc hoặc sắp xếp không trả nhầm cache. Lưu thành công làm mới danh sách, chi tiết và dữ liệu liên quan.
- [x] Lỗi có đường dẫn trường được gắn đúng trường. Lỗi chung hiện đúng ngôn ngữ và không làm mất dữ liệu nhập.
- [x] Kiểm tra thử lại sau mất phản hồi theo ADR 0004. Cùng thao tác dùng lại khóa, thao tác mới dùng khóa khác và không nhân số lần retry.
