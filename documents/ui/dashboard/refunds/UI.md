# Phiếu hoàn tiền — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … hiện đủ ở 1600 px và khuất toàn bộ ở 1366 px. Bảng tràn ngang lần lượt 0 px và 56 px. [Ảnh menu đã mở](actions.png) cho thấy các thao tác hiện có.

[Danh sách](main.png) có nút Ghi nhận hoàn tiền dạng chữ, thiếu biểu tượng thêm như mẫu. Có thể bổ sung nếu muốn thống nhất nhóm nút tạo. Ưu tiên xử lý cột menu ở màn hình hẹp trước.

## Khung chi tiết

[Chi tiết](detail.png) đặt mã phiếu trên mô tả, trạng thái nằm giữa danh sách trường. Đưa nhãn phân hệ lên trên và đặt badge cạnh mã.

[Menu](actions.png) có Bổ sung chứng từ và Hủy phiếu. Trong chi tiết, menu của tệp chỉ xử lý từng tệp. Thêm hàng cuối với Đóng, Bổ sung chứng từ và Hủy phiếu khi được phép, giữ xác nhận hủy.

## Biểu mẫu

[Ghi nhận](create.png) chỉ có Tiếp tục ở bước đầu. Thêm Đóng và đường phân cách. [Bổ sung chứng từ](attachments.png) có Hủy và Lưu chứng từ nhưng thiếu đường phân cách.

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu …, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Đối chiếu quyền với menu của chính bản ghi đó.

## Mã nguồn đối chiếu

[refunds-screen](../../../../client/features/refunds/components/refunds-screen.tsx) · [refund-details](../../../../client/features/refunds/components/refund-details.tsx) · [refund-actions](../../../../client/features/refunds/components/refund-actions.tsx) · [create-refund](../../../../client/features/refunds/components/create-refund.tsx)
