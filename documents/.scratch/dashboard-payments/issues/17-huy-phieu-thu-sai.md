# 17: Hủy phiếu thu sai

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Người có quyền hủy phiếu ghi sai, xem công nợ được tính lại và lập phiếu đúng mà không làm mất chỗ.

**Blocked by:** [15](./15-ghi-nhan-tien-mat.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Cấp quyền hủy phiếu tách biệt với quyền thu. Chỉ hủy phiếu tiền mặt còn hiệu lực sau khi nhập lý do và xác nhận. Từ chối hủy hai lần, hủy chuyển khoản và người chỉ có quyền thu qua HTTP.
- [x] Giữ rõ phiếu gốc đã hủy, người hủy, thời điểm và lý do. Không sửa số tiền gốc hoặc tạo giao dịch hoàn tiền.
- [x] Đơn 10 triệu đã xác nhận do ghi nhầm cọc 5 triệu, hủy phiếu thì số đã thu về 0, cảnh báo công nợ 10 triệu, giữ trạng thái đơn và chỗ.
- [x] Lập lại phiếu đúng 3 triệu thì còn phải thu 7 triệu. Đọc lại thấy cả hai phiếu, chỉ phiếu mới được tính vào khoản đã thu.
