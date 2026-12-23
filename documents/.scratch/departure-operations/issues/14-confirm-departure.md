# 14: Chốt đoàn và đóng bán

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Người có quyền chốt số người đi thực tế, xác nhận khởi hành và đóng bán cùng lúc. Nhân viên vẫn có thể xử lý tài chính hợp lệ.

**Blocked by:** [12](./12-attendance.md), [13](./13-departure-readiness.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 28, 29, 30, 31, 32, 33, 35, 36 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 20, 21, 22, 23, 24, 26, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ cho phép xác nhận từ Đang tập trung với quyền Xác nhận khởi hành. BFF và Booking kiểm tra lại đơn giữ chỗ và các yêu cầu đang chờ cả hai chiều khi ghi, kể cả khi bỏ qua bước xem trước.
- [x] Đoàn 30 chỗ có 28 người có mặt và 2 chỗ chưa có tên phải xác nhận 2 người vắng. Quay lại giữ nguyên. Đồng ý ghi 28 có mặt, 2 vắng, không tạo tên giả, hủy đơn, trả chỗ hoặc hoàn tiền.
- [x] Nếu thêm khách, sửa danh sách hoặc điểm danh đồng thời khiến xác nhận cũ không còn đúng, yêu cầu kiểm tra lại. Lỗi khi lưu không để lại một phần thay đổi về người vắng, trạng thái điều hành hoặc trạng thái bán.
- [x] Thành công chuyển sang Đã khởi hành, đóng bán và ghi lịch sử chuyến cùng Nhật ký hệ thống. Chặn cả thao tác đơn lẻ và hàng loạt có thể mở bán lại, tạo đơn, đổi vào hoặc ra, hủy, sửa số lượng hoặc danh sách hành khách.
- [x] Từ giao diện và API, không cho sửa điểm hẹn, điểm danh hoặc gửi thông báo sau khởi hành. Vẫn cho tra cứu và xuất danh sách theo quyền. Đơn đã xác nhận còn nợ không chặn chốt đoàn. Thu phần còn lại và hoàn tiền hợp lệ vẫn theo quy định hiện có.
