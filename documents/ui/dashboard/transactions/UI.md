# Giao dịch nhận tiền — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … khuất một phần ở 1600 px và khuất toàn bộ ở 1366 px. Bảng tràn ngang lần lượt 27 px và 261 px. [Ảnh menu đã mở](actions.png) cho thấy các thao tác hiện có.

[Danh sách](main.png) có cột mã giao dịch dài. Cố định cột thao tác hoặc phân bổ lại độ rộng mã, bảo đảm xem được mã đầy đủ trong chi tiết.

## Khung chi tiết

[Chi tiết](detail.png) đã có nhãn phân hệ phía trên mã, nhưng trạng thái đối soát nằm trong nội dung. Để badge gần mã và cho phép xuống dòng với UUID dài, tránh chạm nút ×.

Thiếu hàng Đóng cuối khung. Khi đủ điều kiện, nhóm thao tác đối soát hiện có tại đây. Giữ liên kết xem đơn và yêu cầu thanh toán phía trên thông tin. Bản ghi đã khớp không cần nút Sửa hoặc Xóa.

## Biểu mẫu

Đồng bộ giao dịch là thao tác cấp trang. Giữ ở đầu trang và tránh nhầm với hành động cấp dòng.

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu …, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Đối chiếu quyền với menu của chính bản ghi đó.

## Mã nguồn đối chiếu

[payments-screen](../../../../client/features/payments/components/payments-screen.tsx) · [payment-sheet](../../../../client/features/payments/components/payment-sheet.tsx) · [payment-actions](../../../../client/features/payments/components/payment-actions.tsx)
