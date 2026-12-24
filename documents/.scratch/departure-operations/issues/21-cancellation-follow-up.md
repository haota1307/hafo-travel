# 21: Quản lý đơn bị ảnh hưởng

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên theo dõi từng lần hủy tại tab Xử lý hủy chuyến và lọc đơn trên nhiều chuyến tại Đơn đặt tour.

**Blocked by:** [19](./19-cancel-affected-bookings.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 47, 48, 49, 50, 51 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 38, 39, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Hai màn hình và BFF khớp mã đơn, khách, tiền còn giữ theo quyền, người phụ trách, hạn, tiến độ và thao tác. Phân biệt sáu trạng thái xử lý trong spec với trạng thái đơn. Quá hạn là cảnh báo riêng.
- [x] Mặc định giao người phụ trách chuyến hoặc để chưa phân công. Phân công lại từng đơn hoặc hàng loạt, lưu tác nhân, thời điểm, ghi chú từng lần liên hệ và lịch hẹn. Phân công không cấp quyền.
- [x] Kiểm tra đồng hồ trước và sau 48 giờ chưa thống nhất phương án, sau 7 ngày chưa phản hồi. Hiện đúng cảnh báo và danh sách quản lý cần can thiệp, không tự đóng đơn hoặc hết quyền lợi.
- [x] Nhân viên tiếp nhận lựa chọn trực tiếp kể cả đơn không liên kết tài khoản. Không cho đánh dấu xong thủ công hay đổi, xác nhận hoàn, lập phiếu hàng loạt.
