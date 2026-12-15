# 15: Mô phỏng quy trình thanh toán qua Kafka

**What to build:** Lập trình viên chạy ví dụ Booking, Payment và Notification qua Kafka thật để quan sát kết quả nghiệp vụ và xử lý sự cố. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 05, 10, 12

**Status:** resolved

- [x] Booking gửi lệnh thu tiền. Payment mô phỏng phát kết quả cho Booking và Notification ở hai group. Trường hợp thành công chỉ tạo một giao dịch.
- [x] Từ chối thanh toán là kết quả hợp lệ. Ghi nhận kết quả và lưu bền vững phản hồi hoặc gửi thành công trước khi hoàn tất handler. Không retry hoặc chuyển DLT chỉ vì bị từ chối.
- [x] Mô phỏng Payment mất kết nối sau khi cập nhật nhưng trước khi commit. Khi nhận lại, đối chiếu `messageId` và khóa nghiệp vụ để không thu tiền hai lần. Kết quả chưa rõ phải được đối soát.
- [x] Notification lỗi tạm thời rồi thành công hoặc hết lượt và vào DLT. Replay riêng cho Notification không làm Booking xác nhận lại đơn.
- [x] README hướng dẫn chạy từng tình huống với topic và group riêng, nêu kết quả quan sát được. Chỉ dùng service mô phỏng, giữ nguyên app và Outbox hiện tại.
