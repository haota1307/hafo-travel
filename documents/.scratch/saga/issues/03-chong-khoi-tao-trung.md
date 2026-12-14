# 03: Chống khởi tạo trùng

**What to build:** Bên gọi có thể gửi lại yêu cầu bắt đầu Saga sau khi mất phản hồi và nhận đúng mã lần chạy đã tạo. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [01. Chạy Saga đầu tiên](01-chay-saga-dau-tien.md)

**Status:** resolved

- [x] Hai yêu cầu đồng thời cùng nghiệp vụ, chủ thể, khóa và đầu vào chỉ tạo một lần chạy. Bên nhận mô phỏng chỉ quan sát một tác động.
- [x] Sau khi khởi động lại, gửi lại cùng yêu cầu vẫn trả mã cũ dù quy trình đã hoàn tất, miễn là khóa còn được lưu.
- [x] Dùng lại khóa trong cùng phạm vi với dữ liệu khác trả xung đột. Lần chạy cũ giữ nguyên và không phát lệnh mới.
- [x] Cùng khóa ở nghiệp vụ hoặc chủ thể khác được xử lý độc lập. Kiểm chứng cả tranh chấp và mất phản hồi qua `@common/saga` trên PostgreSQL và MongoDB thật.
