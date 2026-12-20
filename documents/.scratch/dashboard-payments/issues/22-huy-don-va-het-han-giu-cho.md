# 22: Hủy đơn và hết hạn giữ chỗ

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên biết số đã thu trước khi hủy đơn và tra được tiền về sau khi chỗ đã trả.

**Blocked by:** [05](./05-nhan-chuyen-khoan-va-xac-nhan-cho.md), [11](./11-huy-mot-yeu-cau.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Trước khi xác nhận hủy đơn đã nhận tiền, cảnh báo đúng số đã thu. Hủy đơn giữ lịch sử và khoản thu thành công, không hoàn tiền tự động.
- [x] Hủy thủ công hoặc hết hạn giữ chỗ trên đơn chưa thanh toán sẽ ngừng các yêu cầu đang chờ, trả chỗ đúng một lần. Đơn đã hủy không nhận thêm yêu cầu thu.
- [x] Tiền về sau hủy, kể cả ngân hàng nhận đúng hạn nhưng báo sau khi đơn đã hủy, vẫn có giao dịch và cảnh báo đối soát. Không tự xác nhận thêm tiền, khôi phục đơn hay giữ lại chỗ.
- [x] Kiểm tra thứ tự hủy và nhận webhook qua HTTP. Xác nhận thủ công trước đó không tự làm tăng tiền đã thu.
