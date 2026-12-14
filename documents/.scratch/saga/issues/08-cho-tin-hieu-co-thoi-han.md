# 08: Chờ tín hiệu có thời hạn

**What to build:** Quy trình có thể hoàn tất một bước ngay, phát lệnh ở bước sau rồi chờ tín hiệu bên ngoài mà vẫn nhường worker cho công việc khác. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [05. Phục hồi khi đổi worker](05-phuc-hoi-khi-doi-worker.md)

**Status:** resolved

- [x] Khi bước thứ hai đã phát lệnh, truy vấn trả về đúng lần chạy, bước đang chờ và thời hạn. Bước kế tiếp chưa bắt đầu.
- [x] Trong lúc chờ, worker vẫn xử lý được một Saga khác mà không cần giữ giao dịch cũ mở.
- [x] Dừng và khởi động lại khi đang chờ. Thời hạn ban đầu giữ nguyên, lệnh đã phát không bị gửi lại và tín hiệu hợp lệ còn hạn cho phép thực hiện đúng bước tiếp theo.
- [x] Nếu hết hạn mà chưa có kết quả, áp dụng cách xử lý đã khai báo cho kết quả chưa rõ. Không mặc định thành công hoặc thất bại.
- [x] Qua `@common/saga`, kiểm chứng cả trường hợp nhận kết quả và hết hạn khi worker đang dừng trên PostgreSQL và MongoDB thật.
