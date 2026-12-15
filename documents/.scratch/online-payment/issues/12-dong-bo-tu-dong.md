# 12: Đồng bộ giao dịch tự động từ SePay

**What to build:** Khi webhook bị mất, Payment tìm lại tiền vào qua lịch sử giao dịch SePay và tiếp tục đồng bộ sau sự cố. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 05, 06

**Status:** resolved

- [x] Dùng API Token và tài khoản của đúng môi trường để truy vấn lịch sử SePay v2. Lần chạy đầu lấy từ thời điểm kích hoạt, bỏ qua giao dịch trước đó. Chu kỳ mặc định 5 phút và cấu hình được.
- [x] Mô phỏng mất webhook và lịch sử nhiều trang. Tìm đủ giao dịch, xác nhận giao dịch khớp và đưa giao dịch thiếu mã hoặc sai số tiền vào đối soát theo cùng quy tắc với webhook.
- [x] Khi tác vụ gián đoạn giữa các trang, khởi động lại tiếp tục từ tiến độ đã lưu, không bỏ sót hoặc nhân đôi giao dịch.
- [x] Khi webhook và đồng bộ cùng thấy một giao dịch, tra cứu và sự kiện Kafka chỉ phản ánh một lần ghi nhận nghiệp vụ.
