# 09: Giao dịch bất thường

**What to build:** Khách đã bị trừ tiền biết khi nào cần liên hệ xác minh. Nhân viên đối soát được khoản bất thường mà không làm sai số dư hay giữ lại chỗ đã trả.

**Blocked by:** [07. Tiếp tục thanh toán](07-resume-payment.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 10, 14, 16 tính từ đầu danh sách.

- [x] Sai số tiền hoặc nội dung không tự xác nhận. Chỉ hiện Giao dịch cần kiểm tra khi xác định được đơn liên quan. Hiển thị mã đơn, cách liên hệ và hướng dẫn kiểm tra trước khi chuyển lại, không lộ dữ liệu đối soát.
- [x] Ngân hàng ghi nhận QR cũ lúc 10:14 và báo hai lần lúc 10:21 sau khi cấp lại cho cùng khoản còn mở. Chỉ thu một lần và dừng QR thay thế. Hai lần chuyển thật cho một khoản đưa lần thừa vào đối soát.
- [x] Tiền theo mã cọc 3 triệu đã đóng sau khi đổi sang trả 10 triệu không xác nhận khoản mới hoặc chỗ. Nhân viên thấy giao dịch cần đối soát.
- [x] Ngân hàng ghi nhận 10:29 nhưng báo lúc 10:32 sau khi đơn bị hủy 10:30. Giữ tiền thực nhận để xử lý, không khôi phục đơn hoặc trừ lại chỗ. Kiểm tra bằng thông báo SePay mô phỏng và đọc lại kết quả hai phía.
