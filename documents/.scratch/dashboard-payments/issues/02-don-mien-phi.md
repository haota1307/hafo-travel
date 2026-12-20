# 02: Đơn miễn phí

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên lập đơn miễn phí cho đoàn đủ chỗ và nhận ngay xác nhận mà không cần thu tiền.

**Blocked by:** None (can start immediately)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Đơn 0 VNĐ đủ chỗ được xác nhận ngay khi tạo, kể cả trước ngày khởi hành. Trừ số chỗ đúng một lần, không chờ hết hạn giữ chỗ.
- [x] Đơn miễn phí chưa thu tiền hiện **Không cần thanh toán** và số còn phải thu bằng 0. Không có yêu cầu thanh toán, QR hay giao dịch 0 VNĐ.
- [x] Từ chối đơn vượt sức chứa và giữ nguyên số chỗ. Đơn có giá trị dương vẫn theo quy tắc giữ chỗ hiện hành.
- [x] Đối chiếu trạng thái và sức chứa khi đọc lại đơn và lịch khởi hành qua HTTP.
