# 03: Danh sách Tour đã đặt

**What to build:** Trong tài khoản, khách tìm đơn theo trạng thái và thời gian chuyến đi, kể cả đơn nhân viên đã liên kết.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 17, 19, 21, 22 tính từ đầu danh sách.

- [x] Dùng đơn đã có để kiểm tra hai tài khoản trùng email liên hệ hoặc số điện thoại. Danh sách chỉ trả đơn thực sự liên kết với phiên hiện tại, bất kể nguồn tạo. Phiên chưa đăng nhập không đọc được dữ liệu.
- [x] Thẻ có ảnh, mã đơn, tour, ngày đi, số khách, tổng tiền và trạng thái. Kiểm tra cả sáu tab Tất cả, Chờ thanh toán, Sắp khởi hành, Đang diễn ra, Đã hoàn thành và Đã hủy.
- [x] Đơn hết hạn giữ chỗ thuộc Đã hủy. Tour một ngày diễn ra trong ngày đi. Phân loại theo ngày không đổi trạng thái đã xác nhận. Thiếu thời lượng không suy đoán đã hoàn thành.
- [x] Kiểm tra danh sách trống, tải, lỗi và chuyển tab trên điện thoại và máy tính ở cả hai ngôn ngữ.
