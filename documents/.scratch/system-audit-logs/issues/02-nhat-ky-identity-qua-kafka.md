# 02: Chuyển nhật ký Identity sang Kafka

**What to build:** Khi nhân viên sửa vai trò hoặc tài khoản, thay đổi đã lưu xuất hiện một lần trên dashboard qua Kafka. Người dùng vẫn xem được lịch sử và tiếp tục làm việc khi Kafka tắt. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Dùng chín thao tác hiện có làm luồng kiểm chứng từ Identity đến Audit. Chuyển cả mục đang chờ với mã gốc. Chỉ ghi qua Kafka sau chuyển đổi, giữ đường đọc gRPC qua BFF. Không phụ thuộc bộ lọc mới.
- [x] Lưu thay đổi và sự kiện trong cùng giao dịch MongoDB. Khi ghi mục chờ thất bại, cả hai cùng hoàn tác. Lưu không đổi hoặc thử lại cùng thao tác đã xử lý không sinh mục trùng.
- [x] Theo ADR 0006 và 0008, giữ messageId bằng eventId, khóa phân vùng là mã đối tượng, giữ processId, thời điểm nghiệp vụ và nội dung đã giới hạn tại nguồn. Không đưa thông tin liên hệ, token hay mật khẩu vào nhật ký.
- [x] Audit xác nhận qua Kafka sau khi lưu. Nhận lại cùng mã và nội dung chỉ xác nhận lại. Nguồn chỉ xóa đúng mục đã được Audit xác nhận, không xóa vì broker tiếp nhận hoặc phản hồi sai nguồn hay sai mã.
- [x] Kiểm thử với Kafka và MongoDB bằng thao tác qua BFF, tắt rồi bật Kafka, đọc lại danh sách và chi tiết trên dashboard. Ghi rõ cách bật luồng, khởi tạo topic và chuyển tiếp mục cũ để vận hành có thể kiểm chứng.
