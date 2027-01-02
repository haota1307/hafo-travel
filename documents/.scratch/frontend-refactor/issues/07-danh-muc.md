# 07: Refactor Danh mục

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Dùng chung hook điều khiển tạo, xem, sửa và xác nhận xóa cho Điểm đến, Điểm tập trung và Chính sách độ tuổi.

**Blocked by:** 04, 06

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Cả ba danh mục mở đúng bản ghi, giới hạn thao tác theo quyền và quay về đúng trạng thái khi hủy sửa hoặc hủy xóa.
- [x] Lưu thành công cập nhật danh sách. Lưu lỗi giữ bản nháp. Xóa bị từ chối hiển thị đúng lý do và giữ bản ghi.
- [x] Kiểm tra nơi sử dụng và thao tác hàng loạt, gồm xử lý trùng độ tuổi. Theo ADR 0014, sửa Điểm đến cập nhật dữ liệu tham chiếu, còn Điểm tập trung và Chính sách độ tuổi đã áp dụng chỉ đổi khi chủ động cập nhật.
