# 02: Chuyển các màn hình sang tài nguyên mới

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Chuyển toàn bộ giao diện đang sử dụng sang bản dịch và phạm vi CSS riêng của dashboard để có thể gỡ demo an toàn.

**Blocked by:** 01

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Các màn hình thật và component dùng chung không còn đọc nhóm dịch hoặc phụ thuộc selector của demo.
- [x] Kiểm tra bảng, lịch, popup, thông báo, trình biên tập nội dung và xem trước Hành trình ở cả hai theme. Nhãn tiếng Việt và tiếng Anh giữ nguyên nghĩa.
- [x] Cập nhật selector trong kiểm thử liên quan. Xác minh demo vẫn mở được cho tới bước gỡ bỏ.
