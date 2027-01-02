# 08: Refactor Đơn đặt tour, Thanh toán và Hoàn tiền

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Tách điều hướng, danh sách, cấu hình cột và thao tác đặc thù để nhân viên tìm và xử lý đúng đơn, khoản thanh toán hoặc hoàn tiền.

**Blocked by:** 04, 05, 06

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Mở liên kết tới bản ghi, đổi bộ lọc, sắp xếp, phân trang và xuất dữ liệu giữ đúng lựa chọn và URL hiện có.
- [x] Kiểm tra xem chi tiết, hủy đơn, đổi chuyến, thu tiền và hoàn tiền với quyền đủ và thiếu. Giữ nguyên điều kiện hiển thị và xác nhận.
- [x] Đối chiếu số tiền, trạng thái và lịch sử sau thành công hoặc lỗi. Thử lại không phát sinh thao tác ngoài hợp đồng hiện có.
