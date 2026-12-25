# Nhật ký hệ thống — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … hiện đủ ở 1600 px và hiện đủ ở 1366 px.

[Bảng](main.png) có [menu …](actions.png) ở cột cuối. Cột Hành động mô tả sự kiện, không phải nút mở chi tiết. Không có nút thêm hay chọn hàng loạt là phù hợp với màn hình tra cứu.

## Khung chi tiết

[Chi tiết](detail.png) đúng thứ tự nhãn và tên sự kiện. Thiếu hàng Đóng sau khối dữ liệu, người dùng phải quay lên dấu × hoặc dùng phím tắt. Thêm đường phân cách và nút Đóng bên phải.

Giữ chế độ chỉ đọc. Không thêm Chỉnh sửa, Xóa hay badge trạng thái giả cho sự kiện.

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu …, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Chỉ hiển thị thao tác xem.

## Mã nguồn đối chiếu

[audit-logs-columns](../../../../client/features/audit-logs/components/audit-logs-columns.tsx) · [audit-log-detail](../../../../client/features/audit-logs/components/audit-log-detail.tsx)
