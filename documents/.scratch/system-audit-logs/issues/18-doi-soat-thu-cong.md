# 18: Đối soát thủ công

**What to build:** Người quản lý biết nhân viên nào đã hoàn tất đối soát và những yêu cầu thanh toán nào thay đổi trong cùng lần xử lý. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 17

**Status:** resolved

- [x] Qua BFF, thử cả đánh dấu giao dịch đã xử lý và xác nhận ghép giao dịch với yêu cầu thanh toán. Giao dịch chuyển từ Cần đối soát sang Đã đối soát với đúng nhân viên thực hiện.
- [x] Nếu xác nhận làm yêu cầu thanh toán thành công hoặc hủy yêu cầu thay thế, mỗi đối tượng thực sự thay đổi có một mục và cùng mã xử lý. Không ghi thêm lần tiếp nhận giao dịch.
- [x] Thao tác bị từ chối, xử lý lại không làm đổi dữ liệu và hoàn tác không sinh thêm mục. Không nhân đôi mục do Payment phát nhiều sự kiện nghiệp vụ liên quan.
- [x] Tìm theo mã xử lý trên dashboard VI/EN để đối chiếu các đối tượng. Ghi lý do chuẩn hóa khi có, không lưu ghi chú đối soát tự do, số tiền hay dữ liệu ngân hàng trong nhật ký.
