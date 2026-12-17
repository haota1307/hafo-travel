# 17: Nhận tiền và đồng bộ

**What to build:** Nhân viên đối soát lần theo một giao dịch nhận tiền đến yêu cầu thanh toán liên quan, kể cả khi webhook và đồng bộ cùng phát hiện giao dịch. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 16

**Status:** resolved

- [x] Dùng nhà cung cấp giả lập gửi webhook và trả cùng giao dịch qua đồng bộ, thử cả hai thứ tự và trường hợp đồng thời. Chỉ có một lần ghi nhận giao dịch, đúng tác nhân của luồng thực sự lưu dữ liệu.
- [x] Webhook và đồng bộ tự động ghi hệ thống. Đồng bộ thủ công phát sinh thay đổi ghi nhân viên khởi chạy. Đồng bộ không có thay đổi hoặc chỉ gặp giao dịch đã xử lý không sinh thêm mục.
- [x] Với khoản khớp, ghi trạng thái thành công của yêu cầu và các yêu cầu thay thế thực sự bị hủy. Với khoản chưa khớp, thể hiện giao dịch Cần đối soát và lý do chuẩn hóa. Mỗi đối tượng thay đổi có mục riêng cùng mã xử lý.
- [x] Qua BFF và dashboard VI/EN, đối chiếu mã nội bộ và trạng thái. Nhật ký không có số tiền, thông tin ngân hàng hoặc nội dung webhook. Các sự kiện nghiệp vụ của Payment vẫn hoạt động như cũ.
