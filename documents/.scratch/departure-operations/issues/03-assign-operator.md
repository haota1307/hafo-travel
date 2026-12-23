# 03: Phân công phụ trách chuyến

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Quản lý giao, thay đổi hoặc bỏ nhân viên phụ trách chính. Nhân viên lọc nhanh các chuyến được giao cho mình.

**Blocked by:** [02](./02-departure-operations.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 2, 3, 35, 36 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 1, 2, 26, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ nhân viên có quyền Sửa mới được lưu phân công. Chỉ chọn tối đa một nhân viên nội bộ đang hoạt động có quyền xem Điều hành khởi hành. BFF từ chối cả khi gửi trực tiếp lựa chọn không hợp lệ.
- [x] Tải lại danh sách và chi tiết hiển thị cùng người phụ trách. Chuyến tôi phụ trách cập nhật đúng với cả người cũ và người mới sau khi đổi hoặc bỏ phân công.
- [x] Chuyến chưa phân công vẫn điều hành được. Việc phân công không cấp thêm quyền và không cản đồng nghiệp đã có quyền hỗ trợ.
- [x] Đối chiếu thay đổi, người thực hiện và thời gian trong lịch sử chuyến và Nhật ký hệ thống.
