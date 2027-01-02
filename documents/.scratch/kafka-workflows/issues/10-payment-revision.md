# 10: Điều chỉnh tổng tiền và hạn giữ chỗ

**What to build:** Nhân viên lưu thay đổi đơn khi Payment gián đoạn. Khách chỉ tiếp tục thanh toán sau khi cập nhật đủ khoản thu.

**Blocked by:** None (can start immediately)

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 1, 3, 15, 17 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Booking lưu lệnh qua Outbox cùng thay đổi hợp lệ, dùng bookingId làm khóa phân vùng và số thứ tự tăng dần theo đơn. Payment trả kết quả gắn với đúng lệnh và lưu kết quả để trả lại khi trùng.
- [x] Kiểm thử phiên bản 3 tới trước phiên bản 2 chứa hạn giữ chỗ mới. Chờ khôi phục bản thiếu, áp dụng đủ theo thứ tự. Lệnh hoặc kết quả trùng không làm lùi tổng tiền hay mất thời hạn.
- [x] Khi đơn giảm từ 5 triệu xuống 4 triệu đồng mà Payment đang dừng, màn hình báo đang cập nhật, ẩn QR cũ và API chặn tạo hoặc cấp lại QR. Đơn khác hoạt động bình thường.
- [x] Khi nhận đủ xác nhận, trình duyệt tự cập nhật số tiền còn phải thu và chỉ cho thanh toán nếu đơn còn hiệu lực. Tạo QR vẫn qua gRPC.
