# 14: Phục hồi sự kiện khi Kafka gặp sự cố

**What to build:** Bên gọi vẫn tra cứu được kết quả thanh toán khi Kafka tạm dừng và bên nhận lấy lại sự kiện sau khi kết nối phục hồi. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 04

**Status:** resolved

- [x] Tạm ngắt Kafka trong lúc ghi nhận thành công qua nhà cung cấp giả lập. Tra cứu gRPC vẫn trả kết quả sau khi Payment khởi động lại.
- [x] Khôi phục Kafka và kiểm tra bên nhận lấy được sự kiện còn thiếu. Nếu mất xác nhận gửi, các lần giao lại giữ cùng `messageId` và phiên bản trạng thái, không ghi nhận thêm lần thu.
- [x] Mô phỏng lỗi ghi Outbox làm hoàn tác thay đổi nghiệp vụ. Tra cứu không thấy thành công dở dang và bên nhận không nhận sự kiện cho giao dịch đã hoàn tác. Thử lại hợp lệ vẫn thành công.
- [x] Kiểm chứng với PostgreSQL và Kafka thật theo mẫu Audit Outbox và ví dụ thanh toán Kafka, tách dữ liệu và nhóm nhận của bộ kiểm thử.
