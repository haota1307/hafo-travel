# 16: Xuất danh sách đoàn ra Excel

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên tải danh sách đoàn hiện tại để sử dụng tại điểm hẹn khi không có mạng.

**Blocked by:** [12](./12-attendance.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 9, 36 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 24, 26, 29 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ cho tải khi có quyền Xuất Excel và quyền xem chuyến. Người chỉ có quyền Xem bị từ chối khi gọi trực tiếp BFF. Xuất được ở cả ba trạng thái điều hành.
- [x] Mở file Excel kiểm tra thông tin chuyến, điểm hẹn và từng dòng gồm mã đơn, họ tên, ngày sinh, nhóm tuổi, giới tính, số điện thoại, ghi chú và kết quả điểm danh.
- [x] Đối chiếu với danh sách tại lúc xuất. Đúng số chỗ của đơn xác nhận, giữ tên tiếng Việt, người trùng tên và chỗ chưa bổ sung, loại đơn đã hủy hoặc chuyển đi. Sửa điểm danh rồi tải lại phản ánh kết quả mới.
