# Yêu cầu tư vấn — mẫu bố cục

[Tổng hợp](../UI.md)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … hiện đủ ở 1600 px và hiện đủ ở 1366 px.

[Danh sách](main.png) đặt tên trang và mô tả bên trái, nút thêm bên phải. Tìm kiếm và bộ lọc ở trái, Hiển thị ở phải. Tên khách mở chi tiết. [Menu …](actions.png) nằm ở cột cuối và hiện trọn ở cả hai chiều rộng.

## Khung chi tiết

[Chi tiết](detail.png) có nhãn phân hệ phía trên, tên và badge trạng thái trên cùng một dòng. Bên dưới là khối nhãn–giá trị và đơn liên quan. Tạo đơn đặt tour nằm trong khối liên quan.

Sau nội dung có đường phân cách. Xóa yêu cầu ở trái khi có quyền xóa. Đóng và Chỉnh sửa ở phải khi được phép sửa. Đóng vẫn có khi chỉ xem. Dấu × ở đầu là lối đóng bổ sung. Hàng nút đi sau nội dung, không ghim sát đáy màn hình.

## Biểu mẫu

[Tạo](create.png) có Đóng và Thêm yêu cầu. [Sửa](edit.png) có Đóng và Lưu thay đổi, giữ Xóa bên trái khi được phép. Dùng cùng vị trí cho hành động tương đương trên trang khác.

## Mã nguồn đối chiếu

[inquiry-sheet](../../../../client/features/inquiries/components/inquiry-sheet.tsx) · [inquiry-columns](../../../../client/features/inquiries/components/inquiry-columns.tsx) · [inquiry-form](../../../../client/features/inquiries/components/inquiry-form.tsx)
