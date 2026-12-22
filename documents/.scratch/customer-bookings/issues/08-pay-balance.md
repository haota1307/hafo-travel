# 08: Thanh toán phần còn lại

**What to build:** Sau khi cọc, khách thanh toán hết số dư và cùng nhân viên nhận biết đơn đã quá hạn trả tiền.

**Blocked by:** [07. Tiếp tục thanh toán](07-resume-payment.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 8, 13, 15 tính từ đầu danh sách.

- [x] Đơn 10 triệu đã cọc 3 triệu cho trả một lần 7 triệu. Nếu nhân viên đã thu thêm 2 triệu thì chỉ còn 5 triệu. Khách không thể tự chia nhỏ kể cả qua HTTP.
- [x] Kiểm tra trước và sau 23:59 ngày liền trước ngày đi theo giờ Việt Nam. Khi quá hạn còn nợ, khách và nhân viên thấy cảnh báo, đơn đã xác nhận giữ nguyên chỗ và vẫn trả được.
- [x] Khi nhận đủ, chi tiết và dashboard cùng hiển thị số dư 0, không còn cảnh báo nợ hay thao tác thu thêm. Gửi lại kết quả không cộng tiền lần hai.
