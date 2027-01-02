# 09: Hoàn tất chuyển đổi email

**What to build:** Khôi phục các yêu cầu gửi thư đang xử lý khi chuyển đổi mà không gửi trùng hoặc mất trạng thái.

**Blocked by:** 06, 07, 08

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 2, 3, 13, 14 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Đối chiếu yêu cầu cũ của Identity và Booking. Mỗi yêu cầu còn hạn được xử lý một lần, yêu cầu hết hạn kết thúc đúng chính sách.
- [x] Mô phỏng nhà cung cấp đã nhận thư nhưng mất phản hồi. Đối chiếu hoặc thử lại cùng khóa và nội dung trong hạn chống trùng. Ngoài hạn không tự gửi khi chưa xác minh được.
- [x] Khởi động lại sau khi lưu thành công và trước khi trả kết quả chỉ phát lại kết quả. Kiểm tra trạng thái ở các màn hình hiện có.
- [x] Xác minh mọi bên gọi đã chuyển đổi rồi bỏ đường gRPC gửi thư cũ. Giữ RPC tra cứu và kiểm tra hiệu lực. Kafka gián đoạn không kích hoạt gửi song song.
