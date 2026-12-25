# Yêu cầu thanh toán — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … hiện đủ ở 1600 px và khuất toàn bộ ở 1366 px. Bảng tràn ngang lần lượt 0 px và 86 px. [Ảnh menu đã mở](actions.png) cho thấy các thao tác hiện có.

[Danh sách](main.png) có hai nút tạo QR và ghi nhận tiền mặt. Thứ bậc chính và phụ đã rõ. Ưu tiên giữ cột thao tác dễ thấy khi bảng hẹp.

## Khung chi tiết

[Chi tiết](detail.png) đúng thứ tự nhãn phân hệ và mã. Trạng thái nằm trong nội dung. Đưa badge lên cạnh mã để còn thấy khi chuyển sang [Giao dịch](transactions.png) hoặc [Lịch sử](history.png).

Thiếu Đóng ở cuối khung. `PaymentActions` đã có hành động phụ thuộc trạng thái như hủy yêu cầu hoặc cấp lại. Nhóm các hành động hợp lệ vào hàng cuối, giữ liên kết đơn hàng trong nội dung. Không thêm Sửa hay Xóa cho giao dịch thành công.

## Biểu mẫu

[Tạo QR](create-qr.png) và [Ghi nhận tiền mặt](cash.png) chỉ có nút thực hiện ở cuối. Bổ sung đường phân cách và Đóng bên trái nút chính.

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu …, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Đối chiếu quyền với menu của chính bản ghi đó.

## Mã nguồn đối chiếu

[payments-screen](../../../../client/features/payments/components/payments-screen.tsx) · [payment-sheet](../../../../client/features/payments/components/payment-sheet.tsx) · [payment-actions](../../../../client/features/payments/components/payment-actions.tsx) · [create-payment](../../../../client/features/payments/components/create-payment.tsx)
