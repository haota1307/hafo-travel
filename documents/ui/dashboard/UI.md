# Đối chiếu bố cục dashboard

Đây là kết quả đo trước khi đồng bộ. Xem [quy chuẩn hiện hành](CONVENTIONS.md) khi nghiệm thu giao diện mới.

Chuẩn đối chiếu là [Yêu cầu tư vấn](inquiries/UI.md). Phạm vi gồm 10 trang quản lý và Tổng quan. Bỏ qua Cài đặt website, Phân quyền, Nội dung website và Hành trình.

## Ưu tiên khi chỉnh giao diện

1. **Đảm bảo mở được thao tác trên từng dòng.** Điều hành chuyến thiếu menu. Năm trang khác có menu nhưng cột cuối bị khuất ở ít nhất một kích thước đã đo. Kiểm tra [khung bảng](../../../client/components/shared/data-table/grid.tsx) và [vùng cuộn ngang](../../../client/components/ui/table.tsx) trước khi sửa riêng từng bảng.
2. **Thống nhất phần cuối chi tiết.** Cả 10 trang quản lý dưới đây đều thiếu hàng có nút Đóng như [mẫu](inquiries/detail.png). Đặt đường kẻ sau nội dung, hành động nguy hiểm bên trái nếu có, Đóng và thao tác chính bên phải. Giữ quyền, trạng thái và bước xác nhận hiện có. Không ép đủ ba nút.
3. **Thống nhất đầu khung và biểu mẫu.** Nhãn phân hệ ở trên, tên hoặc mã và badge ở dưới nếu bản ghi có trạng thái. Giữ các tab, avatar và khối liên quan. [DashboardSheet](../../../client/features/dashboard/components/dashboard-sheet.tsx) hiện chỉ cung cấp khung cuộn và xử lý đóng. Mỗi màn hình tự bố trí nội dung.

## Tra cứu từng trang

| Trang                                          | Menu ở 1600 px | Menu ở 1366 px | Phần cần xem                          |
| ---------------------------------------------- | -------------- | -------------- | ------------------------------------- |
| [Yêu cầu tư vấn](inquiries/UI.md)              | Hiện đủ        | Hiện đủ        | Mẫu đối chiếu                         |
| [Tổng quan](overview/UI.md)                    | Không áp dụng  | Không áp dụng  | Bộ lọc theo kỳ                        |
| [Đơn đặt tour](bookings/UI.md)                 | Khuất toàn bộ  | Khuất toàn bộ  | Trạng thái đơn và thao tác theo tab   |
| [Lịch khởi hành](departures/UI.md)             | Khuất một phần | Khuất toàn bộ  | Sửa, xóa và trạng thái mở bán         |
| [Điều hành chuyến](departure-operations/UI.md) | Thiếu          | Thiếu          | Cột thao tác và nút cấp chuyến        |
| [Yêu cầu thanh toán](payments/UI.md)           | Hiện đủ        | Khuất toàn bộ  | Tạo QR, tiền mặt và trạng thái        |
| [Giao dịch nhận tiền](transactions/UI.md)      | Khuất một phần | Khuất toàn bộ  | Mã dài và đối soát                    |
| [Phiếu hoàn tiền](refunds/UI.md)               | Hiện đủ        | Khuất toàn bộ  | Chứng từ và hủy phiếu                 |
| [Tài khoản nội bộ](users/UI.md)                | Hiện đủ        | Hiện đủ        | Avatar, trạng thái và quyền sửa       |
| [Tài khoản khách hàng](customers/UI.md)        | Hiện đủ        | Hiện đủ        | Khung dùng chung với tài khoản nội bộ |
| [Vai trò](roles/UI.md)                         | Hiện đủ        | Hiện đủ        | Vai trò hệ thống và thao tác sửa      |
| [Nhật ký hệ thống](audit-logs/UI.md)           | Hiện đủ        | Hiện đủ        | Chế độ chỉ đọc                        |

## Cách đọc kết quả

Đo bằng Playwright trên Chromium, giao diện tiếng Việt, sidebar mở, cao 1000 px, cột mặc định và bản ghi đầu tiên. So sánh biên nút … với vùng nhìn thấy của bảng trước khi cuộn ngang. Ảnh menu đã mở có thể được trình duyệt tự cuộn đến nút. Số đo trong từng file là độ tràn của toàn bảng.

Đối chiếu ảnh và mã nguồn ở trạng thái hiện có. Chưa kiểm tra mọi vai trò, mọi trạng thái nghiệp vụ hay màn hình di động. Các đề xuất chỉ sắp xếp lại thao tác đã có, không cấp thêm quyền.
