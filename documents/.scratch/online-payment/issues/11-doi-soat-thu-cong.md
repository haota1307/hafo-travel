# 11: Đối soát thủ công

**What to build:** Người có quyền xử lý ghi nhận cách giải quyết từng giao dịch, ghép khoản tiền thật với yêu cầu phù hợp và tra lại lịch sử. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 10

**Status:** resolved

- [x] BFF kiểm tra `payment.reconcile`. Người chỉ có quyền xem không thể thay đổi giao dịch. Xác nhận và đánh dấu đã xử lý bắt buộc có lý do, lưu người thực hiện từng thao tác.
- [x] Với giao dịch sai mã nhưng đúng số tiền, người phụ trách ghép và xác nhận cho yêu cầu còn hiệu lực. Tra cứu thấy khoản đã thanh toán và giao dịch đã đối soát. Bên nhận nhận `succeeded` và `reconciled` qua Outbox.
- [x] Từ chối xác nhận khi giao dịch không tồn tại, đã dùng, sai số tiền, yêu cầu đã kết thúc hoặc khoản đã thu. Hai lần xác nhận đồng thời không thể sử dụng cùng khoản tiền hai lần. Không cho nhập giao dịch giả.
- [x] Đánh dấu đã xử lý mà không ghép yêu cầu đưa giao dịch ra khỏi danh sách chờ đối soát và phát `payment.event.reconciled.v1` mà không xác nhận thanh toán. Truy được lịch sử sau xử lý.
