# 05: Cập nhật hành khách tại chuyến

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên bổ sung hoặc chỉnh sửa danh sách từ chuyến và thấy cùng kết quả khi mở lại đơn đặt tour.

**Blocked by:** [01](./01-passenger-identity.md), [04](./04-passenger-manifest.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 7, 25, 26 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 4, 5, 6, 7, 27 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Người có quyền Xem và sửa đơn được bổ sung họ tên, nhóm tuổi. Ngày sinh, giới tính, số điện thoại và ghi chú là tùy chọn. Áp dụng hạn sửa đơn và mốc tuổi trên đơn.
- [x] Lưu thành công cập nhật ngay số đủ và thiếu trên chuyến và đơn. Vượt số chỗ từng nhóm hoặc sai nhóm tuổi theo ngày sinh bị từ chối, dữ liệu cũ được giữ nguyên.
- [x] Sửa thông tin giữ đúng người. Thao tác Thay hành khách cấp mã mới và giữ lịch sử người cũ. Xóa một người để lại chỗ chưa bổ sung đúng nhóm, không tự điều chỉnh số chỗ đặt.
- [x] Đối chiếu lịch sử, tác nhân và kết quả qua BFF sau khi sửa, thay và xóa. Người thiếu quyền sửa đơn không thực hiện được cả từ màn hình và API. Ghi chú nội bộ không xuất hiện trên trang khách.
