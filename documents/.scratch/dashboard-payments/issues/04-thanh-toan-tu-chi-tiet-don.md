# 04: Thanh toán từ chi tiết đơn

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên mở tab Thanh toán trong chi tiết Đơn đặt tour để xem các khoản liên quan hoặc tạo yêu cầu cho chính đơn đang xem.

**Blocked by:** [03](./03-thu-toan-bo-bang-qr.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Tab hiển thị đúng các khoản của đơn, tổng giá trị, số đã thanh toán và số còn phải thu. Yêu cầu đang chờ không làm giảm công nợ.
- [x] Tạo từ tab của đơn và từ trang Thanh toán đều cho phép lấy QR và mở lại cùng yêu cầu ở cả hai nơi. Không cần chọn lại đơn khi đã mở chi tiết.
- [x] Từ yêu cầu hoặc giao dịch đã ghép, mở đúng đơn liên quan. Người thiếu quyền không thể dùng liên kết hoặc API chi tiết để vượt quyền.
- [x] Chi tiết yêu cầu có **Tổng quan**, **Giao dịch**, **Lịch sử**. Xem được người đặt, khoản thu, trạng thái, thời hạn, thông tin chuyển khoản, các lần nhận tiền liên quan và thay đổi đã ghi nhận.
