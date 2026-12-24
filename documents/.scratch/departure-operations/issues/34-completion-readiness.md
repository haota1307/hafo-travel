# 34: Kiểm tra đầy đủ điều kiện kết chuyến

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên kiểm tra toàn bộ điều kiện ngay trước khi xác nhận và biết chính xác khoản nào phải giải quyết, khoản nào được bàn giao.

**Blocked by:** [29](./29-handover-customer-balances.md), [30](./30-handover-internal-expenses.md), [32](./32-reopen-completed-departure.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 54, 56, 57, 59, 60, 61, 64, 66 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 40, 41, 42, 44, 45, 46, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Trên cùng chuyến có nợ, chờ hoàn, chưa đối soát, tiền mặt, chi hộ và sự cố, hiển thị số liệu cùng từng lý do chặn. Chặn khi khách chưa an toàn, tiền đã nhận chưa ghi thu hoặc việc thiếu người hay hạn. Nếu có thiếu hụt, chỉ bỏ chặn sau khi có giải trình và quản lý đã xác nhận hướng xử lý.
- [x] Lập đủ phiếu cho tiền mặt và phụ phí đã thu, xử lý các điểm chặn rồi cho kết chuyến với việc đã bàn giao dù còn nợ hoặc thiếu hóa đơn. Không yêu cầu chứng từ hoàn tất cho việc nội bộ còn mở.
- [x] Thay đổi khoản thu, điều chỉnh giá hoặc sửa phân công giữa lúc xem và xác nhận qua hai phiên BFF. Nếu ảnh hưởng kết quả thì yêu cầu kiểm tra lại, không lưu một phần, không gửi thư khi thất bại.
- [x] Thử đồng thời, gửi lại sau mất phản hồi và xác nhận lại sau mở chuyến. Đọc lại trạng thái, giao dịch, lịch sử và công việc qua Dashboard, BFF. Chỉ một kết quả cho mỗi lần xác nhận hợp lệ, không mất hoặc nhân đôi việc.
