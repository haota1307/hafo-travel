# 32: Mở lại chuyến đã hoàn thành

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên sửa kết quả điều hành và kết chuyến lại mà vẫn giữ các công việc đã bàn giao.

**Blocked by:** [28](./28-handover-tasks.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 36, 66 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 46, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ Sửa điều hành được mở lại từ Đã hoàn thành, bắt buộc lý do. Từ chối sai trạng thái hoặc thiếu quyền qua Dashboard và BFF.
- [x] Trở về Đã khởi hành, vẫn đóng bán. Đọc lại thấy lịch sử lần trước, tác nhân và lý do, không mất giao dịch, chứng từ, người nhận hoặc tiến độ việc.
- [x] Xác nhận lại với giờ về hoặc kết quả đã sửa không nhân đôi việc, không phát thêm yêu cầu gửi thư cảm ơn. Với việc thông thường vẫn cho cập nhật khi chuyến đã hoàn thành.
