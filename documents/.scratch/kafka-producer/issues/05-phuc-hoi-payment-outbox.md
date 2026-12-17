# 05: Phục hồi Payment Outbox

**What to build:** Nhân viên đối soát vẫn tra cứu được khoản tiền đã nhận khi Kafka gián đoạn. Khi kết nối phục hồi, Payment gửi lại sự kiện còn chờ mà không phát sinh giao dịch thanh toán thứ hai. [Spec Kafka Producer](../../../specs/kafka-producer.md)

**Blocked by:** 02, 03

**Status:** resolved

- [x] Dùng lại ca phục hồi Payment Outbox với PostgreSQL và Kafka thật. Khi ghi mục chờ thất bại, thay đổi thanh toán hoàn tác và không phát sự kiện cho giao dịch đó.
- [x] Ngắt Kafka tùy chọn khi ghi nhận thanh toán, sau đó khởi động lại Payment. Tra cứu gRPC vẫn trả đúng kết quả đã lưu và mục trong `payment_outbox` vẫn còn.
- [x] Khôi phục Kafka và kiểm tra bên nhận lấy được cả sự kiện tồn trước khi nâng cấp. Topic, phiên bản, key, `messageId` và `processId` khớp dữ liệu nguồn.
- [x] Mô phỏng broker đã ghi nhưng bên gửi mất xác nhận. Worker gửi lại cùng định danh và chỉ xóa mục sau khi nhận xác nhận của broker. Payment vẫn có một giao dịch và không cần chờ Audit Receipt cho sự kiện thanh toán.
