# 07: Hủy phiếu hoàn tiền

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên hủy phiếu ghi sai từ lịch sử trên đơn và có thể lập phiếu thay thế trong khi vẫn tra được phiếu gốc.

**Blocked by:** [02](./02-ghi-nhan-hoan-tien-mat-cho-don-da-huy.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 21, 28, 30, 35. Tiêu chí 10, 13, 18, 23 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Chỉ người có quyền Sửa phiếu hoàn được hủy phiếu còn hiệu lực. Yêu cầu nhập lý do và xác nhận. Không cho sửa trực tiếp nội dung phiếu hay xóa lịch sử.
- [x] Hiển thị Đã hủy cùng người hủy, thời điểm và lý do. Giữ nguyên mã, thông tin thực trả và người lập. Hủy phiếu không thu hồi tiền từ khách.
- [x] Loại khoản đã hủy khi tính tổng hoàn, công nợ, hạn mức và trạng thái. Hủy phiếu duy nhất đưa đơn về Chưa hoàn tiền. Khi còn phiếu khác chỉ loại đúng khoản đã hủy.
- [x] Cho phép lập phiếu thay thế trong hạn mức đã khôi phục. Mã giao dịch chỉ có trên phiếu đã hủy không cản trở việc ghi nhận lại.
- [x] Qua BFF, kiểm tra thiếu quyền, thiếu lý do, hủy hai lần và nhận lại sự kiện lập phiếu sau khi hủy. Không khôi phục phiếu đã hủy, không cộng hạn mức hai lần và không thay đổi chỗ.
