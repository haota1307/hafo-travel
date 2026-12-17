# 04: Bảo toàn Retry, DLT, Replay và offset

**What to build:** Khi một thông điệp lỗi, partition khác vẫn tiến lên. Người vận hành có thể phát lại đúng bản ghi cho nhóm bị ảnh hưởng mà không lặp tác vụ của nhóm đã thành công. [Spec Kafka Producer](../../../specs/kafka-producer.md)

**Blocked by:** 02

**Status:** resolved

- [x] Dùng Kafka thật và hai partition. Với lỗi tạm thời an toàn kéo dài, handler chạy mặc định bốn lượt kể cả lần đầu, giữ cùng ID và thứ tự trong partition. Dữ liệu sai không kích hoạt retry nghiệp vụ.
- [x] Với `PAUSE_PARTITION`, giữ vị trí lỗi và chặn thông điệp kế tiếp cùng partition. Với `DEAD_LETTER`, chế độ chỉ nhận vẫn ghi được DLT riêng của group dù producer nghiệp vụ tắt.
- [x] Chỉ commit sau khi handler thành công hoặc broker xác nhận đã ghi DLT. Khi ghi DLT thất bại, có cảnh báo và khởi động lại cùng group vẫn đọc được bản ghi lỗi.
- [x] Phát lại thủ công theo topic DLT, partition và offset. Chỉ group đích đã bật nhận Replay nhận được bản ghi, giữ `messageId`, key và `processId`. Lịch sử ghi được cả lần thành công và thất bại.
- [x] Giữ cách đọc `EARLIEST`, `LATEST` và ưu tiên offset hợp lệ đã commit. Khi giao lại sau khi đã ghi nghiệp vụ nhưng chưa commit, tác vụ chống trùng chỉ tạo một kết quả.
