# 06: Chuẩn hóa form và quản lý trạng thái

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Thống nhất cách nhập, lưu, hủy và đóng khung để người dùng kiểm soát bản nháp ở các form hiện có.

**Blocked by:** None (can start immediately)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Giữ React Hook Form và Zod, suy type từ schema khi cùng contract. Loại bỏ state và effect dư, giữ validation riêng tại feature.
- [x] Form chưa thay đổi đóng ngay. Khi có nguy cơ mất dữ liệu, các cách thoát hiện có đều cảnh báo, kể cả tải lại hoặc đóng tab.
- [x] Hủy ở khung con giữ bản nháp khung cha. Hủy xác nhận đưa người dùng về đúng nội dung đang sửa.
- [x] Kiểm tra lưu thành công, lỗi trường và lỗi máy chủ trên form đại diện. Lỗi giữ dữ liệu và cho phép thử lại.
