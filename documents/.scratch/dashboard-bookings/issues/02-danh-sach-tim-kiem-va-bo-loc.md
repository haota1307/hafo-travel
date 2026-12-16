# 02: Danh sách, tìm kiếm và bộ lọc

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên tìm và mở đơn thật trên bảng đồng bộ với Lịch khởi hành.

**Blocked by:** [01](./01-tao-va-xem-don-dat-tour.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Bảng phân trang, sắp xếp mới nhất trước. Hiển thị mã đơn và người đặt, hành trình, ngày khởi hành, số khách, tổng tiền, trạng thái và menu theo quyền. Không có xác nhận hoặc hủy hàng loạt.
- [x] Bật tắt được ngày tạo, hạn giữ chỗ và nhân viên tạo. Tìm theo mã, tên, điện thoại hoặc email. Sắp xếp tăng hoặc giảm theo từng cột dữ liệu trên toàn bộ kết quả trước khi phân trang.
- [x] Thanh công cụ hiển thị Hành trình, Trạng thái, Ngày đặt và Ngày khởi hành theo thứ tự này. Hai khoảng ngày dùng cùng bộ lọc với Nhật ký quản trị.
- [x] Mở từ liên kết trạng thái trên Tổng quan lọc đúng dữ liệu. Chọn dòng mở chi tiết đúng đơn. Xử lý tải, lỗi và danh sách rỗng riêng biệt.
- [x] Không nạp đơn mẫu hay tạo dữ liệu giả. Giao dịch mẫu trùng mã không mở đơn thật. Thiếu booking.get_all không đọc được danh sách hoặc chi tiết qua BFF.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
