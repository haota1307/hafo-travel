# 02: Hoàn thiện khu vực điều hành

**What to build:** Nhân viên theo dõi công việc hiện tại qua bốn thẻ gọn, bảng yêu cầu tư vấn gần đây và danh sách chuyến sắp khởi hành. Các khối này tiếp tục dùng dữ liệu thực. [Spec Tổng quan](../../../specs/dashboard-overview.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Giữ các thẻ Yêu cầu mới, Chưa phân công, Cần liên hệ lại hôm nay và Chuyến sắp khởi hành. Giữ cách đếm hiện có và các liên kết đến đúng danh sách hoặc hàng đợi.
- [x] Bảng yêu cầu gần đây giữ thông tin khách hàng, hành trình, trạng thái và liên kết chi tiết. Danh sách chuyến giữ tên hành trình, ngày, giá, liên kết chi tiết và chỉ lấy chuyến đang mở từ hôm nay. Mỗi danh sách giữ thao tác Xem tất cả.
- [x] Chuyến thực chỉ có sức chứa thì hiển thị tổng số chỗ, không tự điền số đã đặt hoặc thanh tiến độ. Khi có số chỗ xác nhận thực và đủ quyền xem cả lịch khởi hành lẫn đơn đặt tour, hiển thị số chỗ đã xác nhận trên sức chứa, phần trăm và thanh tiến độ.
- [x] Từng nguồn chỉ được truy vấn khi có cả quyền vào trang nghiệp vụ và quyền đọc danh sách tương ứng. Với quyền chỉ xem lịch, nhân viên thấy chuyến và sức chứa nhưng không thấy số chỗ đã đặt hoặc tỷ lệ lấp đầy.
- [x] Kiểm tra với phản hồi API lần lượt đang tải, rỗng, lỗi rồi thành công. Khối tương ứng hiển thị Skeleton, trạng thái trống, nút thử lại rồi dữ liệu thật. Thử lại một nguồn giữ nguyên nội dung nguồn còn lại, không thêm tầng tự động thử lại hoặc thay bằng dữ liệu mẫu.
- [x] Khi có phần kinh doanh, khu vực điều hành nằm bên dưới và bốn thẻ nhỏ gọn hơn thẻ kinh doanh. Khi chỉ có một danh sách được phép xem, danh sách đó sử dụng chiều rộng còn lại.
- [x] Nghiệm thu trên trang Tổng quan bằng tiếng Việt và tiếng Anh, ở chế độ sáng và tối trên desktop, tablet và mobile. Dùng thành phần chung của dashboard và giữ nguyên backend.
