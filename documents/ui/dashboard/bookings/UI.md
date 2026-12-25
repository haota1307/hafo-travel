# Đơn đặt tour — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … khuất toàn bộ ở 1600 px và khuất toàn bộ ở 1366 px. Bảng tràn ngang lần lượt 200 px và 434 px. [Ảnh menu đã mở](actions.png) cho thấy các thao tác hiện có.

[Đơn đặt tour](main.png) giữ [Bộ lọc khác](filters.png). [Xử lý hủy chuyến](cancellations/UI.md) đã tách thành trang riêng trong nhóm Kinh doanh. Ưu tiên thu gọn cột dài hoặc cố định cột thao tác bên phải để mở menu mà không cuộn ngang.

## Khung chi tiết

[Chi tiết](detail.png) đưa tên người đặt lên trước mã đơn. Trạng thái nằm sâu trong Tổng quan. Đặt nhãn phân hệ trên tên, giữ mã đơn cạnh tên và đưa badge trạng thái đơn lên đầu để còn thấy khi đổi tab.

Cuối khung xem chưa có nút Đóng. Thêm Đóng sau nội dung các tab. Đơn trong ảnh đã hủy nên [menu](actions.png) chỉ có Chi tiết và Tạo đơn từ đơn cũ. Với đơn cho phép sửa, đưa Chỉnh sửa vào hàng nút và dùng lại điều kiện `bookingActions`. Không suy ra mọi đơn đều được sửa hoặc hủy.

## Biểu mẫu

[Tạo đơn](create.png) dùng Đóng và Lưu nhưng thiếu đường phân cách trên hàng nút. Giữ riêng hành động theo tab [Thanh toán](payments.png) và [Hành khách](passengers.png).

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu …, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Đối chiếu quyền với menu của chính bản ghi đó.

## Mã nguồn đối chiếu

[bookings-screen](../../../../client/features/bookings/components/bookings-screen.tsx) · [booking-sheet](../../../../client/features/bookings/components/booking-sheet.tsx) · [booking-form](../../../../client/features/bookings/components/booking-form.tsx)
