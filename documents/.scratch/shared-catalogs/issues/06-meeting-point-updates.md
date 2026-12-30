# 06: Cập nhật Điểm tập trung đã liên kết

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Nhân viên xem các chuyến dùng một điểm tập trung, so sánh thay đổi và chủ động cập nhật đúng chuyến cần sửa.

**Blocked by:** [05](05-departure-meeting-selection.md)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 6, 7, 8, 9, 18, 20, 21, 38 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 3, 7, 12, 13, 18, 23, 25 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Cột Đang sử dụng đếm cả chuyến đã tùy chỉnh còn liên kết. Mở danh sách ưu tiên chuyến sắp đi. Người thiếu quyền xem chi tiết chỉ nhận tổng số, không nhận nội dung hoặc đường dẫn bị giới hạn qua API.
- [x] Sửa riêng địa chỉ trên một chuyến rồi sửa điểm gốc. Chuyến đó hiển thị đồng thời Đã tùy chỉnh và Danh mục đã cập nhật. Xem so sánh rồi hủy giữ nguyên dữ liệu.
- [x] Áp dụng lại và lưu cho một trong hai chuyến chỉ thay dữ liệu từ mục gốc ở chuyến đó. Ngày giờ, số liên hệ, lưu ý riêng và chuyến còn lại giữ nguyên. Đọc lại thấy giá trị mới và lịch sử tương ứng.
- [x] Ngừng sử dụng giữ liên kết và hiện nhãn tại chuyến. Vẫn chỉnh được thông tin riêng hoặc chuyển sang điểm đang hoạt động, không được áp dụng lại mục đã ngừng kể cả qua HTTP. Kích hoạt lại cho phép chọn mới.
- [x] Xóa mục còn tham chiếu bị chặn kèm lý do. Khi chuyển hết liên kết, tổng số được cập nhật và xóa thành công. Chặn áp dụng thay đổi cho chuyến đã khởi hành.
