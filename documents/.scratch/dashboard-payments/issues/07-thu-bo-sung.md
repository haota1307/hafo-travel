# 07: Thu bổ sung

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Sau khi khách đặt cọc, nhân viên thu phần còn lại qua nhiều đợt mà không vượt giá trị đơn.

**Blocked by:** [06](./06-thu-coc.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Sau cọc chỉ chọn **Thanh toán bổ sung** hoặc **Thanh toán toàn bộ**. Điền sẵn phần còn phải thu khi thu bổ sung và cho phép nhập khoản nhỏ hơn. Mỗi đợt có khoản cần thu riêng.
- [x] Đơn 10 triệu đã thu 3 triệu, thu tiếp 2 triệu rồi 5 triệu thì số còn phải thu lần lượt là 5 triệu và 0, trạng thái cuối là **Đã thanh toán**.
- [x] Với 3 triệu đã thu và 2 triệu đang chờ trên đơn 10 triệu, công nợ vẫn là 7 triệu nhưng chỉ được yêu cầu thêm tối đa 5 triệu. Không tính hai lần một khoản được cấp lại QR.
- [x] Cho hai nhân viên cùng gửi yêu cầu vượt hạn mức cộng gộp qua HTTP. Chỉ nhận các khoản còn hợp lệ tại thời điểm ghi, báo rõ phần đang chờ và không để lại khoản vượt mức.
