# 13: Tạo đơn từ phiếu hoặc trực tiếp

**What to build:** Nhân viên tra được đơn đặt tour mới theo mã đơn và đối chiếu việc đóng phiếu tư vấn nếu đơn được tạo từ phiếu. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 10

**Status:** resolved

- [x] Tạo đơn trực tiếp qua BFF ghi một mục tạo đơn đúng nhân viên, mã đơn và thời điểm. Không có mục đóng phiếu khi đơn không liên kết phiếu.
- [x] Tạo đơn từ phiếu đang mở ghi một mục tạo đơn và một mục đóng phiếu với hai mã sự kiện riêng và cùng mã xử lý. Phiếu không đổi trạng thái không sinh mục đóng phiếu mới.
- [x] Khi giao dịch tạo đơn bị hủy, không có đơn mới, thay đổi phiếu hoặc mục nhật ký dở dang. Phát lại cùng yêu cầu đã xử lý không tạo thêm mục.
- [x] Trên dashboard VI/EN, tìm mã đơn và mã xử lý để đối chiếu hai đối tượng. Giữ nguyên lịch sử riêng của đơn, không nhập lại lịch sử cũ và không đưa dữ liệu hành khách hay liên hệ vào nhật ký chung.
