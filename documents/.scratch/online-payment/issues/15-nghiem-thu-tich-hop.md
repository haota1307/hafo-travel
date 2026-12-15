# 15: Kiểm chứng toàn bộ luồng và tài liệu tích hợp

**What to build:** Lập trình viên có thể tự chạy luồng thanh toán từ lúc tạo QR đến khi nhận kết quả, kiểm tra lỗi và đối chiếu đủ 28 tiêu chí của spec mà không cần Booking thật. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 09, 11, 13, 14

**Status:** resolved

Theo phạm vi nghiệm thu local đã chốt, 78 kiểm thử trong 14 bộ kiểm thử đã qua với PostgreSQL và Kafka thật. Webhook được ký tại máy và API lịch sử SePay được giả lập. [Hướng dẫn tích hợp](../../../../server/apps/payment/README.md) đối chiếu 28 tiêu chí và mô tả cách kiểm chứng riêng trên SePay Test Mode.

- [x] Chạy luồng tích hợp với bên gọi gRPC mô phỏng Booking, BFF qua HTTP, Payment thật, PostgreSQL và Kafka thật. Kiểm tra cả năm loại sự kiện, định danh và phiên bản khi gửi lại hoặc nhận đảo thứ tự.
- [x] Kiểm thử tự động với nhà cung cấp giả lập bao gồm mất phản hồi, thay mã, chuyển trùng, sai số tiền, hủy, hết hạn, đối soát thủ công đồng thời với webhook, đồng bộ bù và khôi phục Kafka. Mỗi khoản chỉ thành công một lần.
- [x] Đối chiếu webhook, lịch sử, kết quả tra cứu và Kafka bằng giao dịch đúng mã và thiếu mã trong kiểm thử local. Ghi rõ SePay Test Mode thật chưa được kiểm chứng do chưa có cấu hình, không dùng tiền thật.
- [x] Hướng dẫn cấu hình biến môi trường, ngân hàng, mẫu mã, HMAC, webhook và API Token, chạy `mock` và `test`, ví dụ Booking dùng gRPC, quyền đối soát, contract Kafka và cách xử lý sự cố. Không ghi thông tin bí mật.
- [x] Đối chiếu từng tiêu chí trong spec với kết quả quan sát được. Dọn dữ liệu thử riêng và dừng các tiến trình đã bật để kiểm thử.
