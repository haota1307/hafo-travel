# 01: Chọn chuyến và đăng nhập

**What to build:** Khách xem giá dự kiến theo lịch khởi hành và thành phần đoàn, đăng nhập rồi tiếp tục bước nhập thông tin với đúng lựa chọn ban đầu.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 1, 3, 22 tính từ đầu danh sách.

- [x] Từ chi tiết tour, đổi chuyến hoặc số người lớn, trẻ em, em bé cập nhật giá và số chỗ dựa trên dữ liệu thực. Chưa tạo đơn hoặc giữ chỗ.
- [x] Chỉ tiếp tục khi có ít nhất một người lớn và tối đa 10 khách kể cả em bé. Đoàn lớn hơn hoặc muốn đi trong ngày được hướng dẫn liên hệ nhân viên.
- [x] Khách đăng nhập khi chuyển sang bước 2 và trở lại đúng tour, lịch, số lượng từng nhóm và ngôn ngữ. Khách đã đăng nhập đi thẳng tới bước 2.
- [x] Kiểm tra tiếng Việt và tiếng Anh trên điện thoại và máy tính với lịch trống, hết chỗ, đang tải và lỗi kết nối.
