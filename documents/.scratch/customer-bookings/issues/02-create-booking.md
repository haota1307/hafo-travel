# 02: Tạo đơn và giữ chỗ

**What to build:** Khách xác nhận thông tin và chi phí để nhận một mã đơn gắn với tài khoản, biết thời hạn giữ chỗ hoặc được xác nhận ngay với tour miễn phí.

**Blocked by:** [01. Chọn chuyến và đăng nhập](01-select-departure.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 2, 3, 4, 5, 6, 7, 22 tính từ đầu danh sách.

- [x] Điền sẵn họ tên, email, điện thoại và bắt buộc đủ ba trường. Sửa riêng liên hệ trên đơn, cho nhập yêu cầu đặc biệt và hoãn nhập danh sách. Không thay đổi hồ sơ hoặc chủ đơn.
- [x] Chỉ tạo sau khi xác nhận bước 2. Từ chối yêu cầu chưa đăng nhập, thiếu người lớn hoặc vượt 10 khách kể cả khi gọi trực tiếp. Đoàn 10 người đủ điều kiện đặt được.
- [x] Giá đổi thì yêu cầu xác nhận lại. Thiếu chỗ thì báo số còn lại và cho sửa. Hai tài khoản tranh chỗ cuối chỉ một bên thành công. Giá đơn đã tạo giữ nguyên khi giá chuyến đổi.
- [x] Cùng tài khoản và chuyến chỉ có một đơn chờ còn hạn, kể cả khi gửi đồng thời hoặc thử lại sau mất phản hồi. Mở lại đơn chờ, cảnh báo trước khi đặt thêm nếu đã xác nhận và bỏ qua đơn đã hủy.
- [x] Theo giờ Việt Nam, đơn lúc 10:00 giữ đến 10:30, lúc 23:50 đêm trước ngày đi giữ đến 23:59. Hết hạn tự hủy đơn chờ và trả chỗ. Không tự đặt trong ngày đi. Giữ mặc định 24 giờ của đơn thủ công.
- [x] Đơn miễn phí đủ chỗ xác nhận ngay và bỏ qua QR. Đơn có phí trả mã đơn và hạn thực tế để tiếp tục thanh toán.
- [x] Kiểm tra tiến trình ba bước bằng cả hai ngôn ngữ. Tóm tắt ở bên phải trên máy tính, thanh tổng tiền và nút tiếp tục không che biểu mẫu trên điện thoại.
