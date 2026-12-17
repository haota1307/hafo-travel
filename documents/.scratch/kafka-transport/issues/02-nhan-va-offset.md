# 02: Nhận qua ServerKafka và giữ thứ tự partition

**What to build:** Mỗi group nhận đúng sự kiện hoặc lệnh và tiếp tục từ vị trí an toàn sau gián đoạn. [Spec](../../../specs/kafka-transport.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

**Type:** enhancement

- [x] NestJS khám phá controller EventPattern dùng Payload và Ctx. Giữ typed topic, DTO, byte gốc, cặp topic và group duy nhất, nhiều group và quyền nhận lệnh.
- [x] Retry đúng offset với backoff và jitter trong khi partition khác tiến. PAUSE_PARTITION và lỗi DLT giữ vị trí. Replay giữ đúng group và lịch sử.
- [x] EARLIEST, LATEST, rebalance, mất kết nối khi đang xử lý, health và shutdown có AbortSignal không bỏ qua bản ghi chưa hoàn tất.

## Nghiệm thu

Đã xác minh controller nhận DTO và key có dạng JSON, group với nhiều partition, hai instance cùng group, lỗi khi đang xử lý, retry, DLT và Replay. Bộ offset đạt 7/7. Trước khi sửa, khi offset đã commit nhỏ hơn vị trí đầu còn giữ, group LATEST bật Replay nhận cả 300 và 400. Sau khi sửa, chỉ nhận 400 được phát sau khi group sẵn sàng. Đã kiểm tra thêm việc chuyển leader khi handler đang chạy trên [cụm hai broker](04-tich-hop.md).
