# Đồng bộ bố cục dashboard

## Mục tiêu và phạm vi

Dùng Yêu cầu tư vấn làm mẫu cho bảng, khung xem và biểu mẫu của các trang quản trị trong [báo cáo](../ui/dashboard/UI.md). Giữ bố cục Tổng quan và các trang đặc thù đã loại trừ.

## Hành vi mong muốn

- Đơn đặt tour và Xử lý hủy chuyến là hai trang trong nhóm Kinh doanh. Trang con `/dashboard/bookings/cancellations` giữ quyền xem đơn và xem chi tiết điều hành, cho phép mở đơn tại chỗ và giữ bộ lọc khi đóng. Danh sách theo từng chuyến trong Điều hành chuyến vẫn hoạt động độc lập.

- Người dùng mở được menu ở cuối dòng khi bảng tràn ngang. Điều hành chuyến có lối mở chi tiết qua menu.
- Khi xem chi tiết, người dùng phải chọn thao tác trước khi nhập liệu. Ở Điều hành chuyến, Chỉnh sửa từ menu hoặc cuối khung mở cùng biểu mẫu phân công và thông tin tập trung theo trạng thái chuyến.
- Khung bên phải có nhãn, tiêu đề, trạng thái khi phù hợp và hàng nút luôn dễ thấy. Đóng không ghi dữ liệu. Hành động thay đổi dữ liệu dùng luồng hiện có.
- Khi lỗi vẫn có thể đóng hoặc thử lại. Trong lúc lưu, giữ điều kiện chặn đóng và gửi lặp.

## Quyền và contract liên quan

Giữ API, phân quyền và điều kiện nghiệp vụ hiện có. Chỉ đưa thao tác hợp lệ lên khung chi tiết.

## Tiêu chí nghiệm thu

- [x] Xử lý hủy chuyến có URL riêng, xuất hiện trong menu và tìm kiếm theo quyền. Đơn đặt tour không còn hai tab chuyển trang.
- [x] Menu hiển thị trọn ở 1366 và 1600 px với sidebar mở.
- [x] Cuộn nội dung dài vẫn thấy hàng nút. Có thể đóng chi tiết, mở chỉnh sửa khi có quyền và thoát mà không lưu.
- [x] Trang chỉ đọc không có nút ghi. Các tab và liên kết liên quan vẫn sử dụng được.
- [x] Có quy chuẩn dùng chung và liên kết từ hướng dẫn frontend.

## Câu hỏi nghiệp vụ còn mở

Không có.
