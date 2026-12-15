# 03: Tạo QR chuyển khoản SePay

**What to build:** Khách có thể quét QR hoặc nhập tay cùng thông tin ngân hàng và mã thanh toán ngắn từ kết quả tạo yêu cầu. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 01

**Status:** resolved

- [x] Chọn nhà cung cấp SePay qua cấu hình môi trường mà không đổi contract gRPC. `test` tách khỏi dữ liệu thật, chỉ `production` được cấu hình rõ ràng mới dùng tài khoản thật. Giữ `mock` làm mặc định local.
- [x] Dùng một tài khoản nhận mỗi môi trường. Giải mã QR từ `bankTransfer.qrCodeUrl` cho đúng ngân hàng, tài khoản, số tiền VND và nội dung trong kết quả. Trả riêng tên chủ tài khoản để đối chiếu.
- [x] Với tiền tố mặc định `DH`, mã gồm 7 ký tự như `DH7K3M9`. Năm ký tự ngẫu nhiên thuộc `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
- [x] Khi hai lần tạo cho hai khoản khác nhau sinh trùng mã, cấp lại mã khác cho yêu cầu chưa có mã. Kiểm thử cả khi tạo đồng thời và bảo đảm không tái sử dụng mã đã cấp.
- [x] Hướng dẫn cấu hình mẫu mã riêng cho Test Mode và Live, hậu tố chữ và số dài đúng 5 ký tự. Không đưa bí mật vào tài liệu hay source.
