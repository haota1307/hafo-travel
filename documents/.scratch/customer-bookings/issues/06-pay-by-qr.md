# 06: Thanh toán QR SePay

**What to build:** Khách chọn cọc hoặc trả đủ ở bước 2 và theo dõi giao dịch QR trong bước 3 cho tới khi thấy kết quả.

**Blocked by:** [02. Tạo đơn và giữ chỗ](02-create-booking.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 7, 8, 9, 11, 22 tính từ đầu danh sách.

- [x] Với đơn 10 triệu, chọn cọc 30% tạo khoản 3 triệu hoặc trả đủ 10 triệu. Hiển thị mã đơn, tour, ngày đi, tổng giá trị, số phải chuyển và số dư dự kiến đúng lựa chọn.
- [x] Cho tải ảnh QR và sao chép riêng ngân hàng, chủ tài khoản, số tài khoản, số tiền và nội dung. Đếm ngược riêng hạn giữ chỗ và hạn QR 15 phút, không vượt thời gian giữ còn lại.
- [x] Khi QR đang chờ, kiểm tra mỗi 5 giây hoặc theo nút bấm. Dừng khi rời màn hình hoặc kết thúc. Mất kết nối không hiển thị thành công giả.
- [x] Mô phỏng SePay báo đúng hạn qua luồng Booking và Payment. Đủ cọc thì xác nhận và còn 7 triệu, trả đủ thì dư nợ bằng 0. Không cho tạo hay đọc QR của đơn khác.
- [x] Màn hình thành công hiển thị đúng đơn ở cả hai ngôn ngữ và có nút Xem đơn đặt tour. Kiểm tra đích chi tiết trong ticket 07 khi hai luồng gặp nhau.
