# Lịch khởi hành — đối chiếu bố cục

[Tổng hợp](../UI.md) · [Chuẩn Yêu cầu tư vấn](../inquiries/UI.md) · [Ảnh chi tiết chuẩn](../inquiries/detail.png)

## Danh sách và thao tác dòng

Playwright với sidebar mở, trước khi cuộn ngang. Nút … khuất một phần ở 1600 px và khuất toàn bộ ở 1366 px. Bảng tràn ngang lần lượt 26 px và 260 px. [Ảnh menu đã mở](actions.png) cho thấy các thao tác hiện có.

[Danh sách](main.png) có hai cột trạng thái cạnh nhau. Giữ cả trạng thái mở bán và điều hành, thu gọn phần tên hành trình hoặc cố định cột thao tác.

## Khung chi tiết

[Chi tiết](detail.png) đặt tên hành trình trên mã chuyến, trạng thái mở bán nằm trong danh sách trường. Đưa nhãn Lịch khởi hành lên trên, gom tên, mã và badge mở bán ở đầu.

[Menu](actions.png) có Sửa và Xóa lịch khởi hành nhưng cuối chi tiết không có lối thao tác tương ứng. Bổ sung Xóa bên trái khi hợp lệ, Đóng và Chỉnh sửa bên phải. Phân biệt Đóng khung với Đóng chuyến. Giữ điều kiện từng thao tác và xác nhận xóa.

## Biểu mẫu

[Thêm](create.png) và [Sửa](edit.png) có cặp nút nhưng thiếu đường phân cách. Khi tạo, ô trạng thái Đóng nằm gần nút Đóng, dễ nhầm. Tách hai vùng rõ ràng.

**Khi kiểm tra lại**, mở chi tiết từ dòng và từ menu …, cuộn đến cuối nội dung và kiểm tra Đóng đưa về danh sách mà không thay đổi dữ liệu. Đối chiếu quyền với menu của chính bản ghi đó.

## Mã nguồn đối chiếu

[departures-screen](../../../../client/features/departures/components/departures-screen.tsx) · [departure-sheet](../../../../client/features/departures/components/departure-sheet.tsx)
