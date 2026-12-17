# 03: Health, reconnect và khả năng hoạt động khi Kafka gián đoạn

**What to build:** Service vẫn phục vụ các yêu cầu gRPC độc lập khi Kafka tùy chọn gián đoạn. Người vận hành thấy đúng tình trạng kết nối và ứng dụng tự phục hồi khi broker trở lại. [Spec Kafka Producer](../../../specs/kafka-producer.md)

**Blocked by:** 01

**Status:** resolved

- [x] Kiểm tra `PRODUCER`, `CONSUMER` và `BOTH` qua `KafkaHealthService.check()`. Khi tắt Kafka, không mở kết nối. Vai trò chủ động tắt không làm giảm trạng thái của vai trò đang chạy.
- [x] Ngắt broker trước và sau khi khởi động. Với Kafka tùy chọn, một RPC độc lập vẫn thành công và gửi tin trả lỗi. Với Kafka bắt buộc, khởi động thất bại nếu broker không khả dụng và `ready` chuyển thành false nếu mất kết nối khi đang chạy.
- [x] Không gửi tin mới trong lúc ngắt rồi khôi phục broker. Health vẫn phản ánh gián đoạn và phục hồi theo từng vai trò, phân biệt `disabled`, `healthy`, `degraded` và `unhealthy`. Gửi nhận tiếp tục mà không khởi động lại.
- [x] Giữ cấu hình TLS, SASL, timeout và retry hiện có. Cấu hình sai bị từ chối, lỗi xác thực không bị thử vô hạn. Không nhân số lần retry nghiệp vụ khi kết nối lại.
- [x] Khi dừng, ngừng nhận việc mới và chờ việc đang chạy trong thời hạn cấu hình, mặc định 30 giây. Quá hạn thì báo hủy qua `AbortSignal`. Sau khi mở lại, thông điệp chưa hoàn tất được giao lại.
- [x] Log kết nối, gửi lỗi và phục hồi cho phép truy vết theo metadata phù hợp, không lộ payload, thông tin xác thực hoặc dữ liệu khách hàng.
