# Điều hành chuyến — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Không có nút … ở cả 1600 và 1366 px.

[Danh sách](main.png) chỉ mở chi tiết qua mã chuyến và tên hành trình. Cột cuối hiển thị thông tin cần xử lý. Bổ sung … ở cuối dòng khi có quyền xem, dùng lại thao tác mở chi tiết và lối vào công việc nếu có. Hiện tại nút [Công việc cần xử lý](task-overview.png) nằm bên phải tiêu đề trang. Chọn một công việc để mở tab Công việc sau chuyến. Đóng chi tiết để quay lại danh sách công việc với bộ lọc đã chọn. Menu của hành khách trong tab con không thay thế menu chuyến.

## Khung chi tiết

[Chi tiết](detail.png) đưa mã chuyến lên trước tên hành trình. Xuất Excel chiếm một hàng riêng trước dải tab. Thêm nhãn phân hệ, đặt mã, tên và trạng thái ở đầu. Có thể đưa Xuất Excel vào vùng thao tác đầu khung nếu còn chỗ.

Bổ sung Đóng sau nội dung. Hủy chuyến và [Sửa thông tin tập trung](meeting-edit.png) hiện ở thân tab. Tách hành động cấp chuyến khỏi thao tác lưu từng phần. Giữ Hủy chuyến theo điều kiện hiện có và tránh dùng Chỉnh sửa chung cho cả sáu tab.

## Trạng thái cần kiểm tra

Đối chiếu cả [chuyến trống](passengers.png), [chuyến có đơn](passengers-with-bookings.png) và [thông báo](notifications.png). Giữ Bổ sung hành khách và Xem trước email trong tab tương ứng.

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu mới, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Đối chiếu quyền với menu của chính bản ghi đó.

## Mã nguồn đối chiếu

[departure-operations-screen](../../../../client/features/departure-operations/components/departure-operations-screen.tsx) · [departure-operation-sheet](../../../../client/features/departure-operations/components/departure-operation-sheet.tsx) · [departure-manifest](../../../../client/features/departure-operations/components/departure-manifest.tsx)
