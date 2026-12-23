# 03: Ghi nhận hoàn tiền chuyển khoản

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên ghi đúng khoản đã chuyển trả cho khách và dùng mã giao dịch ngân hàng để phát hiện một lần chuyển bị nhập hai lần.

**Blocked by:** [02](./02-ghi-nhan-hoan-tien-mat-cho-don-da-huy.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 7, 15. Tiêu chí 4, 5, 6, 10 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Cho ghi nhận chuyển khoản kể cả khi đơn chỉ thu tiền mặt. Mã giao dịch ngân hàng không bắt buộc. Chi tiết phiếu hiển thị đúng hình thức và mã nếu có.
- [x] Trên cùng đơn, khi hạn mức vẫn đủ, từ chối mã đã dùng trên phiếu hoàn còn hiệu lực. Không chặn vì mã thuộc phiếu đã hủy hoặc đơn khác.
- [x] Hai khoản có cùng số tiền và mã khác nhau vẫn ghi nhận được khi đủ hạn mức. Không tự chuyển tiền hoặc sửa giao dịch thu gốc.
- [x] Qua BFF, kiểm tra cả khi hai yêu cầu dùng cùng mã đến đồng thời. Chỉ có một phiếu hiệu lực cho mã đó trên đơn. Sau khi bị từ chối, đọc lại lịch sử và hạn mức thấy không bị trừ thêm.
