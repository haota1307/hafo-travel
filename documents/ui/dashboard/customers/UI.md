# Tài khoản khách hàng — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … hiện đủ ở 1600 px và hiện đủ ở 1366 px.

[Danh sách](main.png) có tìm kiếm, bộ lọc, Hiển thị và [menu …](actions.png) đúng vị trí. Tên nhân viên hỗ trợ là liên kết riêng, cần giữ tách biệt với thao tác xem khách hàng.

## Khung chi tiết

[Chi tiết](detail.png) dùng cùng nhãn Chi tiết tài khoản với tài khoản nội bộ. Badge nằm dưới đường kẻ đầu khung. Đổi nhãn thành Tài khoản khách hàng, giữ avatar và đặt trạng thái cạnh tên.

Thiếu Đóng và Sửa thông tin dù menu của bản ghi mẫu cho phép sửa. Khóa tài khoản là hành động riêng. Không tự thêm Xóa hoặc Đổi vai trò theo trang nội bộ.

## Biểu mẫu

[Thêm khách hàng](create.png) và [Sửa](edit.png) thiếu đường phân cách trên nhóm nút. Giữ trường nhân viên hỗ trợ. Kiểm tra hai loại tài khoản khi thay đổi khung dùng chung.

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu …, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Đối chiếu quyền với menu của chính bản ghi đó.

## Mã nguồn đối chiếu

[customers-table](../../../../client/features/customers/components/customers-table.tsx) · [customer-invite-sheet](../../../../client/features/customers/components/customer-invite-sheet.tsx) · [user-detail-sheet](../../../../client/features/users/components/user-detail-sheet.tsx) · [user-row-actions](../../../../client/features/users/components/user-row-actions.tsx) · [user-forms](../../../../client/features/users/components/user-forms.tsx)
