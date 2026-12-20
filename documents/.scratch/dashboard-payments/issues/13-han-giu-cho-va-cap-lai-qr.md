# 13: Hạn giữ chỗ và cấp lại QR

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên cấp lại QR cho khoản còn mở và biết mã nào còn hiệu lực sau khi gia hạn, đổi chuyến hoặc nhận thông báo muộn.

**Blocked by:** [05](./05-nhan-chuyen-khoan-va-xac-nhan-cho.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Khi còn 5 phút giữ chỗ thì hạn QR không vượt 5 phút. Gia hạn đơn giữ nguyên hạn QR. Đổi chuyến làm rút ngắn hạn giữ chỗ thì hủy QR vượt hạn và cho cấp lại.
- [x] QR hết hạn trước hạn giữ chỗ không làm mất chỗ. Người có quyền Tạo được cấp mã mới cho cùng khoản, cùng số tiền và xem lịch sử từng mã.
- [x] Ngân hàng ghi nhận đúng hạn theo mã cũ, báo sau khi cấp lại và khoản chưa thu còn mở thì chỉ xác nhận một lần, hủy mã mới đang chờ. Nếu mã mới đã thu thì lần chuyển cũ cần đối soát.
- [x] Khoản cũ bị đóng do đổi số tiền không được tự xác nhận khi báo muộn. Mô phỏng thời điểm ngân hàng ngay trước, đúng và sau hạn, độc lập với thời điểm webhook.
