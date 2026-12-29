# Quy chuẩn bố cục dashboard

Dùng [Yêu cầu tư vấn](../../../client/features/inquiries/components/inquiry-sheet.tsx) làm mẫu. Áp dụng cho các trang quản lý dạng danh sách. Tổng quan, Cài đặt website, Phân quyền, Nội dung website và trình biên tập Hành trình có bố cục riêng.

## Danh sách

- Dùng `PageHeading` với tiêu đề và mô tả bên trái. Đặt thao tác cấp trang bên phải. Dùng biểu tượng Plus cho nút thêm thông thường. Giữ biểu tượng nghiệp vụ như QR khi cần phân biệt các cách tạo.
- Dùng [bộ bảng chung](../../../client/components/shared/data-table/). Tìm kiếm và bộ lọc nằm bên trái, Hiển thị nằm bên phải. Chỉ thêm chọn dòng khi có thao tác hàng loạt. Giữ phân trang dưới bảng.
- Tên hoặc mã bản ghi mở chi tiết. Cột cuối có `id: "actions"`, tắt sắp xếp và ẩn cột. `DataTableGrid` giữ cột này ở mép phải khi bảng tràn ngang.
- Tên, mã hoặc tiêu đề mở chi tiết dùng `hover:text-table-action focus-visible:text-table-action` như [cột Hành trình](../../../client/features/tours/components/tour-columns.tsx). Không gạch chân khi rê chuột hoặc dùng bàn phím. Màu `table-action` lấy `primary` khi giao diện không đặt màu riêng.
- Dùng [LabeledTooltip](../../../client/components/shared/labeled-tooltip.tsx) cho chú thích và [TooltipButton](../../../client/components/shared/tooltip-button.tsx) cho nút có nhãn truy cập. Không dùng thuộc tính HTML `title` để hiện tooltip mặc định của trình duyệt.
- Dùng `DataTableRowActionsMenu` với nhãn truy cập có tên hoặc mã bản ghi. Sắp xếp theo thứ tự xem, sửa, nghiệp vụ khác, thao tác nguy hiểm. Gắn `destructive` cho thao tác nguy hiểm. Nếu không có thao tác hợp lệ thì ẩn menu.

## Khung bên phải

Dùng [DashboardSheet và các thành phần đi kèm](../../../client/features/dashboard/components/dashboard-sheet.tsx).

- `DashboardSheetHeader` đặt nhãn phân hệ ở trên, tên hoặc mã và trạng thái ở dưới. Cho phép tên dài xuống dòng. Khung hồ sơ có thể thêm avatar. Dùng cùng badge với danh sách.
- `DashboardSheetBody` chứa `DetailList` cho nhóm nhãn và giá trị. Các tab, biểu đồ và thông tin liên quan giữ bố cục phù hợp nội dung. Thao tác riêng của một tab nằm trong tab đó.
- Khi xem chi tiết, chỉ hiển thị giá trị. Chọn Chỉnh sửa ở cuối khung hoặc trong menu … để mở cùng một biểu mẫu. Giữ nhãn phân hệ, tên bản ghi và trạng thái khi chuyển sang chỉnh sửa.
- Dùng `DashboardEditFooter` cho form sửa. Nút Hủy bỏ bản nháp và quay lại bản ghi đang xem. Nút Đóng hoặc dấu × thoát khung hiện tại. Khi có quyền xóa, đặt cùng thao tác xóa bên trái ở cả hai chế độ.
- Mở khung con cho biểu mẫu nghiệp vụ dài. Dùng `wide` khi cần chỉnh sửa bảng nhiều cột như danh sách hành khách. Giữ hộp thoại xác nhận cho thao tác nguy hiểm.
- Trong tab nghiệp vụ, chỉ mở biểu mẫu sau khi người dùng chọn thao tác cụ thể. Ví dụ, tab Thông báo hiển thị lịch sử và các nút soạn trước khi mở nội dung email.
- `DashboardSheetFooter` có nền đặc và đường phân cách, bám đáy khi cuộn. Đặt sau phần nội dung khi xem. Trong biểu mẫu, đặt cuối thẻ form để giữ hành vi submit và validation. Nút thoát dùng `type="button"`.

| Ngữ cảnh | Bên trái                      | Bên phải                    |
| -------- | ----------------------------- | --------------------------- |
| Xem      | Xóa hoặc hủy nghiệp vụ nếu có | Đóng, thao tác chính hợp lệ |
| Chỉ đọc  |                               | Đóng                        |
| Tạo      |                               | Đóng, tạo hoặc tiếp tục     |
| Sửa      | Xóa nếu được hỗ trợ           | Hủy, Lưu thay đổi           |

Tái sử dụng điều kiện phân quyền, trạng thái, handler và hộp xác nhận của từng nghiệp vụ. Hủy chuyến, hủy đơn và hủy phiếu phải phân biệt rõ với thoát khỏi khung. Không bổ sung quyền để đủ số nút.

## Kiểm tra nhanh

1. Mở sidebar và giữ cột mặc định ở chiều rộng 1366 và 1600 px. Kiểm tra nút … hiện đủ, bấm được trước và sau khi cuộn ngang.
2. Mở bản ghi từ tên và menu. Kiểm tra trạng thái, tab, thao tác phù hợp quyền. Cuộn tới cuối và kiểm tra hàng nút không che trường cuối.
3. Thử mở form và thoát khi chưa lưu. Kiểm tra URL, bộ lọc và trang hiện tại. Với khung lồng nhau, đóng khung con phải quay về đúng bản ghi cha.
4. Rê chuột và dùng phím Tab tới tên bản ghi. Kiểm tra chữ đổi màu, không gạch chân và tooltip dùng giao diện chung ở cả chế độ sáng và tối.
