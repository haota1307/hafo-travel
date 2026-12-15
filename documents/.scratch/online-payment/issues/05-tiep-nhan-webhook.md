# 05: Tiếp nhận webhook SePay

**What to build:** SePay thông báo giao dịch qua HTTP của BFF để Payment ghi nhận tiền và phát kết quả như khi chạy với nhà cung cấp giả lập. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 03, 04

**Status:** resolved

- [x] Xác thực HMAC-SHA256 theo quy định SePay trên nội dung gốc. Webhook thiếu chữ ký, sai chữ ký hoặc nội dung bị sửa bị từ chối, không ghi giao dịch hoặc phát sự kiện.
- [x] Gửi webhook hợp lệ qua BFF cho mã đã cấp. Tra cứu qua Payment thấy đúng số tiền, thời điểm và kết quả thành công. Bên nhận Kafka nhận đúng sự kiện.
- [x] Gửi lại cùng webhook, kể cả đồng thời, không tạo thêm khoản thu hay sự kiện nghiệp vụ. Giao dịch tiền ra hoặc đến tài khoản khác không xác nhận yêu cầu.
- [x] Kiểm thử HTTP với dữ liệu đã ký và cấu hình thử riêng. Giữ thông tin xác thực ngoài source và cho phép webhook chuyển cả giao dịch thiếu mã tới Payment để đối soát.
