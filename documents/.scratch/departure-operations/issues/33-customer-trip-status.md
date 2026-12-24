# 33: Đồng bộ trạng thái chuyến phía khách hàng

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Khách theo dõi hành trình thực tế và người đặt nhận thư cảm ơn khi có khách tham gia.

**Blocked by:** [26](./26-complete-departure.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 67, 68 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 46, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Qua HTTP, danh sách và chi tiết đơn, đối chiếu Chuẩn bị, Đang tập trung, Đã khởi hành và Đã hoàn thành với bốn nhãn khách theo spec. Quá ngày dự kiến chưa xác nhận thì không tự hoàn thành chuyến có điều hành.
- [x] Dữ liệu cũ thiếu điều hành dùng lịch trình như trước. Đơn đã chuyển theo chuyến mới. Không để lộ điểm danh, ghi chú, công nợ nội bộ hay đơn người khác.
- [x] Đối chiếu đầu ra Notification. Mỗi đơn có người tham gia nhận một thư gồm tour, thời gian, mã đơn, liên hệ và liên kết nếu có tài khoản. Đơn toàn khách vắng hoặc xác nhận lỗi không nhận thư.
- [x] Xử lý lại kết quả hoàn thành cùng chuyến, kể cả lần xác nhận sau sửa, không gửi thêm thư cho cùng đơn.
