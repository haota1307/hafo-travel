# 18: Ghép giao dịch

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên đối soát ghép một khoản chuyển thiếu hoặc sai mã với yêu cầu phù hợp để ghi nhận đúng khách đã trả tiền.

**Blocked by:** [05](./05-nhan-chuyen-khoan-va-xac-nhan-cho.md), [09](./09-tra-cuu-giao-dich.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Trong giao dịch cần đối soát, tìm yêu cầu theo mã thanh toán, đơn hoặc khách hàng. Chỉ cho ghép từng giao dịch, có quyền đối soát riêng và lý do bắt buộc.
- [x] Chỉ ghép giao dịch có thật, chưa dùng, đúng số tiền, ngân hàng, tài khoản và môi trường với yêu cầu đang chờ còn hạn, khoản chưa thu. Không cho nhập tay giao dịch chuyển khoản.
- [x] Ghép thành công cập nhật trạng thái đối soát, số cần xử lý, giao dịch, yêu cầu và kết quả thanh toán trên đơn đúng một lần. Xem được người ghép, thời điểm và lý do.
- [x] Kiểm tra qua HTTP trường hợp thiếu quyền, sai số tiền, yêu cầu đã kết thúc hoặc hai người đồng thời ghép. Từ chối không làm phát sinh thêm khoản thu.
