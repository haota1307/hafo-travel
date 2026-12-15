# 13: Logging và truy vết message

**What to build:** Người vận hành dùng cùng mã xử lý để lần theo đường đi của thông điệp từ khi gửi đến khi phục hồi. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 04, 10, 12

**Status:** resolved

- [x] Log có hành động, trạng thái và các trường phù hợp với từng chặng như `processId`, `messageId`, topic, group, partition, offset, lượt thử và thời lượng.
- [x] Kiểm chứng DEBUG cho gửi nhận thành công, INFO cho kết nối và replay, WARN cho retry, ERROR cho mất kết nối và chuyển DLT.
- [x] Chạy một thông điệp qua retry, DLT và replay, đối chiếu ID giữa các chặng. Kiểm tra cả log mất kết nối và kết nối lại.
- [x] Đưa dữ liệu nhận diện khách hàng, token và mật khẩu giả vào dữ liệu thử. Kiểm tra log thành công lẫn lỗi không ghi payload hoặc làm lộ các giá trị đó.
