# 09: Xử lý message thất bại

**What to build:** Consumer cô lập thông điệp lỗi hoặc tạm dừng partition khi nghiệp vụ cần đúng thứ tự. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 04, 08

**Status:** resolved

- [x] Dữ liệu sai bỏ qua handler và không retry. Lỗi không thể thử lại hoặc hết lượt áp dụng chính sách của handler. Mặc định `DEAD_LETTER` ghi vào `<topic>.<groupId>.dlt`.
- [x] Bản ghi giữ thông điệp gốc, key, topic, group, partition, offset, ID nếu có, số lượt, mã lỗi và thời điểm lỗi. Xác minh retry và chuyển DLT không đổi ID.
- [x] Chỉ commit sau khi broker xác nhận ghi DLT. Gây lỗi ghi DLT trên môi trường thử, xác minh có cảnh báo, offset không vượt lỗi và mở lại group vẫn đọc được thông điệp.
- [x] Với `PAUSE_PARTITION`, giữ offset và dừng riêng partition lỗi đến khi xử lý sự cố. Trên Kafka thật, partition khác vẫn tiến triển. Với DLT ghi thành công, thông điệp kế tiếp được xử lý.
