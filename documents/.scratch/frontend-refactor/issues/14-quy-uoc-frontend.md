# 14: Chuẩn hóa quy ước phát triển FE

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Giúp người phát triển dùng màn hình thật làm mẫu và phát hiện sớm các import không phù hợp.

**Blocked by:** 03, 04, 05, 06, 07

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Tài liệu dẫn ví dụ Vai trò và Danh mục, giải thích trách nhiệm route, màn hình, bảng, cột, menu, form, khung chi tiết, hook và hàm thuần.
- [x] Nêu tiêu chí đặt tên, khi nào nên gộp hoặc tách, phạm vi tái sử dụng UI, cách gọi API, cache và xử lý lỗi. Không còn hướng dẫn dựa vào demo.
- [x] Xác minh ESLint báo import thừa và vi phạm ranh giới module, chấp nhận import hợp lệ. Không đặt giới hạn số dòng hoặc để lại mẫu lỗi.
