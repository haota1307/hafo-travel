# 19: Đóng đối soát

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên đánh dấu giao dịch đã được xử lý bên ngoài để kết thúc kiểm tra và giữ nguyên kết quả thu tiền.

**Blocked by:** [09](./09-tra-cuu-giao-dich.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Chỉ người có quyền đối soát được chọn **Đánh dấu đã xử lý** cho từng giao dịch cần đối soát, bắt buộc nhập lý do.
- [x] Trạng thái chuyển sang **Đã đối soát**, cập nhật số còn cần xử lý. Chi tiết còn nguyên nguyên nhân ban đầu và có người xử lý, thời điểm, lý do.
- [x] Giao dịch chưa ghép có thể kết thúc mà vẫn chưa gắn yêu cầu. Không tự xác nhận thanh toán, tăng khoản đã thu hay tạo hoàn tiền.
- [x] Gọi HTTP thiếu quyền, thiếu lý do hoặc lặp lại thao tác không làm sai số đếm và lịch sử.
