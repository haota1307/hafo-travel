# 10: Tra cứu giao dịch cần đối soát

**What to build:** Người có quyền xem được yêu cầu thanh toán, danh sách giao dịch cần đối soát và lý do của từng trường hợp qua API nội bộ. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 06

**Status:** resolved

- [x] Qua HTTP của BFF, người có `payment.read` xem được yêu cầu, giao dịch, danh sách cần đối soát và chi tiết từng giao dịch. Người chỉ có quyền mở trang thanh toán bị từ chối.
- [x] Tra cứu phân biệt giao dịch đã khớp, chuyển sai số tiền, chuyển lặp và giao dịch chưa có yêu cầu tương ứng. Hiển thị đúng số tiền thực nhận, thời điểm và nguyên nhân cần kiểm tra.
- [x] Gửi lại thông báo không nhân đôi mục trong danh sách. Xem chi tiết không thay đổi kết quả thanh toán hoặc trạng thái đối soát.
