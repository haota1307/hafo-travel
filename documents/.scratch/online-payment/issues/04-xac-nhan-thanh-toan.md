# 04: Xác nhận thanh toán thành công

**What to build:** Khi nhận đúng tiền qua nhà cung cấp giả lập, Payment xác nhận khoản cần thu và bên nhận Kafka quan sát được kết quả. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 02

**Status:** resolved

- [x] Với yêu cầu đang chờ, giao dịch nhận tiền đúng tài khoản, mã, số tiền và thời hạn chuyển yêu cầu sang `SUCCEEDED`. Tra cứu qua gRPC vẫn đúng sau khi khởi động lại.
- [x] Cùng nhà cung cấp và mã giao dịch được gửi lại hoặc đến đồng thời chỉ tạo một giao dịch nhận tiền và một lần xác nhận nghiệp vụ theo ADR 0007.
- [x] Xác nhận tiền cọc 3 triệu không làm thay đổi yêu cầu 7 triệu của cùng đơn. Không cấp thêm mã cho khoản đã thu. Thử lại thao tác tạo với khóa ban đầu vẫn trả về cùng yêu cầu.
- [x] Lưu kết quả và sự kiện chờ gửi qua Transactional Outbox trong cùng giao dịch PostgreSQL. Bên nhận Kafka quan sát được `payment.event.succeeded.v1` đúng yêu cầu, khoản cần thu và phiên bản trạng thái theo ADR 0006.
