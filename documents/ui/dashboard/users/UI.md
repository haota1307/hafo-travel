# Tài khoản nội bộ — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … hiện đủ ở 1600 px và hiện đủ ở 1366 px.

[Bảng](main.png) và [menu …](actions.png) đã cùng bố cục chuẩn. Không cần thêm cột thao tác.

## Khung chi tiết

[Chi tiết](detail.png) có avatar và tên nhưng badge Hoạt động nằm riêng ở đầu phần thân. Giữ avatar, đưa badge lên cạnh tên và dùng nhãn Tài khoản nội bộ để phân biệt với khách hàng.

Thêm Đóng và Sửa thông tin bên phải, Xóa tài khoản bên trái khi menu cho phép. Giữ kiểm tra tài khoản đang đăng nhập và tài khoản được bảo vệ. Đổi vai trò và Khóa tài khoản có thể ở menu phụ.

## Biểu mẫu

[Mời](invite.png), [Sửa](edit.png) và [Đổi vai trò](change-role.png) thiếu đường phân cách trước nhóm nút. Giữ Hủy khi thao tác quay về chế độ xem. Kiểm tra lại cả trang khách hàng vì hai trang dùng chung `UserDetailSheet`.

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu …, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Đối chiếu quyền với menu của chính bản ghi đó.

## Mã nguồn đối chiếu

[users-columns](../../../../client/features/users/components/users-columns.tsx) · [user-row-actions](../../../../client/features/users/components/user-row-actions.tsx) · [user-detail-sheet](../../../../client/features/users/components/user-detail-sheet.tsx) · [user-forms](../../../../client/features/users/components/user-forms.tsx) · [invite-user-sheet](../../../../client/features/users/components/invite-user-sheet.tsx)
