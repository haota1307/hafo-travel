# Vai trò — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … hiện đủ ở 1600 px và hiện đủ ở 1366 px.

[Danh sách](main.png) và [menu …](actions.png) đúng vị trí. Không cần thêm bộ lọc chỉ để khớp số lượng bộ lọc.

## Khung chi tiết

[Chi tiết](detail.png) đặt tên vai trò trước dòng Chi tiết vai trò. Trạng thái nằm trong danh sách trường. Đặt nhãn Vai trò ở trên, tên và badge cùng hàng. Giữ đường dẫn xem tài khoản thuộc vai trò trong phần liên quan.

Thêm Đóng và Sửa vai trò bên phải, Xóa vai trò bên trái nếu được phép. Tắt vai trò khác với Xóa. Giữ điều kiện cho vai trò hệ thống và các giới hạn theo quyền.

## Biểu mẫu

[Thêm](create.png) và [Sửa](edit.png) thiếu đường phân cách. Cặp Hủy và Lưu khác cách đặt tên ở mẫu. Chỉ đổi Hủy thành Đóng nếu hành vi thực sự đóng khung.

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu …, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Đối chiếu quyền với menu của chính bản ghi đó.

## Mã nguồn đối chiếu

[roles-columns](../../../../client/features/roles/components/roles-columns.tsx) · [role-actions](../../../../client/features/roles/components/role-actions.tsx) · [role-sheet](../../../../client/features/roles/components/role-sheet.tsx) · [role-form](../../../../client/features/roles/components/role-form.tsx)
