# QR chuyển khoản

Chọn `PAYMENT_MODE` trong [cấu hình Payment](../../.env.example). Mặc định `mock` trả URL giả và tài khoản mẫu để kiểm thử ngoại tuyến.

| Chế độ       | Nhóm biến môi trường   | Tài khoản nhận                           |
| ------------ | ---------------------- | ---------------------------------------- |
| `test`       | `PAYMENT_TEST_*`       | Tài khoản mô phỏng trong SePay Test Mode |
| `production` | `PAYMENT_PRODUCTION_*` | Tài khoản thật trên Live                 |

Mỗi nhóm cần `BANK_CODE` (dùng `short_name` theo [danh sách ngân hàng](https://vietqr.app/banks.json), ví dụ `Vietcombank`), `ACCOUNT_NUMBER` (giữ số 0 đầu), `ACCOUNT_NAME`, `WEBHOOK_SECRET` và `API_TOKEN`. Cấp bí mật riêng qua môi trường triển khai. Tách database `PAYMENT_POSTGRES_DATABASE`, Kafka và URL webhook của Test Mode khỏi Live. Chọn tài khoản cho phép dùng chính mã thanh toán làm nội dung chuyển khoản theo [quy tắc VietQR của SePay](https://developer.sepay.vn/vi/tien-ich-khac/tao-qr-code).

## Nhận diện mã

Trên my.sepay.vn, vào **Cấu hình Công ty → Cấu hình chung → Cấu trúc mã thanh toán**. Cấu hình và lưu riêng trong [Test Mode](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/cau-hinh) và [Live](https://developer.sepay.vn/vi/sepay-webhooks/cau-hinh-ma-thanh-toan).

1. Bật nhận diện mã và kích hoạt mẫu có tiền tố trùng `PAYMENT_CODE_PREFIX` (mặc định `DH`, dài đúng 2 ký tự).
2. Chọn **Số và chữ**, đặt độ dài hậu tố tối thiểu và tối đa đều bằng **5**. Payment dùng bảng ký tự `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` để tránh nhầm lẫn. Ví dụ hợp lệ là `DH7K3M9`.
3. Giữ webhook nhận cả giao dịch thiếu mã để đối soát.

Trong Test Mode, gọi `CreatePayment`, đọc ảnh ở `bankTransfer.qrCodeUrl` bằng trình giải mã QR. Đối chiếu ngân hàng, tài khoản, số tiền VND và nội dung với `bankCode`, `accountNumber`, `amount` và `transferContent`. Kiểm tra tên chủ tài khoản riêng qua `accountName`. Chỉ mô phỏng giao dịch trên SePay, không chuyển tiền thật.
