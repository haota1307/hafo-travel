# 16: Đổi QR sang tiền mặt

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Khi khách đổi cách trả tiền, nhân viên thu tiền mặt cho cùng khoản và nhận cảnh báo nếu ngân hàng cũng báo tiền về.

**Blocked by:** [11](./11-huy-mot-yeu-cau.md), [15](./15-ghi-nhan-tien-mat.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Đóng đúng QR đang chờ của khoản được chọn trước khi lập phiếu tiền mặt. Không hủy các khoản khác của đơn, không tính hai lần hạn mức cho cùng khoản.
- [x] Nếu QR vừa được thanh toán thành công, ngăn ghi nhận thêm tiền mặt cho khoản đó. Kiểm tra lại quyền và trạng thái qua HTTP.
- [x] Đã thu cọc tiền mặt 3 triệu rồi mới nhận thông báo chuyển khoản cùng khoản cọc thì chỉ cộng 3 triệu cho đơn, đưa giao dịch ngân hàng vào **Cần đối soát**.
- [x] Gửi lại cùng webhook không tăng số giao dịch, tiền hoặc chỗ. Truy được lịch sử hủy QR và ghi nhận tiền mặt.
