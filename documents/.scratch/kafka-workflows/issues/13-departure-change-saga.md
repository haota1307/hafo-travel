# 13: Chuyển Saga đổi chuyến sang Kafka

**What to build:** Sau khi đổi chuyến, Booking tiếp tục xử lý đúng bước điều chỉnh khoản thu mà không chuyển chỗ thêm lần nữa.

**Blocked by:** 10

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 3, 19 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Booking lưu tiến độ, gửi lệnh và chờ tín hiệu gắn với đúng bước Saga. Chưa xác nhận chênh lệch giá thì chưa mở thanh toán theo giá mới hay cũ.
- [x] Khi Payment đã áp dụng nhưng mất phản hồi, khởi động lại và xác minh hoặc nhận lại kết quả trước khi tiếp tục. Không lặp chuyển chỗ, không tự bù chỉ vì mất kết nối.
- [x] Kiểm thử tín hiệu trùng, tín hiệu muộn và kết quả của bước khác. Chỉ đúng kết quả mới tiếp tục Saga. Giữ hạn nghiệp vụ và quy tắc bù hiện có.
