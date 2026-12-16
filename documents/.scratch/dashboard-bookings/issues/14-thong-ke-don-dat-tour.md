# 14: Thống kê đơn đặt tour trên Tổng quan

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Quản lý xem số liệu đơn thật theo kỳ, so sánh với kỳ trước và mở danh sách tương ứng.

**Blocked by:** [06](./06-xac-nhan-don-thu-cong.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Đếm đơn tạo trong kỳ ở cả ba trạng thái. Tổng trên biểu đồ trạng thái bằng thẻ số đơn. Chỉ cộng lượt khách từ đơn đã xác nhận, kể cả chuyến đã qua ngày đi.
- [x] Đối chiếu xu hướng số đơn, lượt khách và Top 5 hành trình theo đơn xác nhận với dữ liệu BFF ở cả hai kỳ theo giờ Việt Nam. Liên kết mở đúng danh sách hoặc trạng thái.
- [x] Tôn trọng quyền vào trang và booking.get_all. Khi chưa có đơn, số đếm bằng 0. Lỗi không thay bằng dữ liệu mẫu. Thực thu và thanh toán minh họa vẫn có nhãn riêng.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
