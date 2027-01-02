# 09: Refactor Hành trình và Chuyến

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Đơn giản hóa trình biên tập Hành trình, quản lý lịch khởi hành và điều hành Chuyến, giữ các quy tắc riêng của từng luồng.

**Blocked by:** 05, 06

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Nhập và xem trước nội dung theo ngôn ngữ, giá và lịch trình vẫn khớp dữ liệu đã chọn. Hủy khung con không mất bản nháp đang giữ.
- [x] Kiểm tra lưu, tải lại và thử lại khi tạo Hành trình hoặc lịch khởi hành. Bản ghi và khóa chống trùng giữ đúng phạm vi.
- [x] Thông tin Điểm tập trung, sức chứa, hành khách, điểm danh và tiến độ điều hành phản ánh đúng Chuyến và quyền nhân viên.
