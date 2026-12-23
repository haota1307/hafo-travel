# 15: Mở lại chuyến

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Quản lý mở lại chuyến đã khởi hành để sửa điểm danh, giữ nguyên trạng thái đóng bán và truy được lý do.

**Blocked by:** [14](./14-confirm-departure.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 34, 35, 36 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 25, 26, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ người có quyền Mở lại chuyến mới thực hiện được với lý do đã nhập. Thiếu quyền, trống lý do hoặc sai trạng thái bị từ chối qua BFF, giữ nguyên dữ liệu.
- [x] Chuyến trở về Đang tập trung, giữ từng kết quả có mặt và vắng mặt, không tự gửi lại email và không tự mở bán. Mở bán cần thao tác riêng, đúng quyền và điều kiện hiện có.
- [x] Người có quyền điểm danh có thể sửa kết quả và người có quyền xác nhận có thể chốt lại. Việc mở lại không gia hạn sửa đơn. Đối chiếu lý do, người thực hiện và thời gian trên lịch sử chuyến và Nhật ký hệ thống.
