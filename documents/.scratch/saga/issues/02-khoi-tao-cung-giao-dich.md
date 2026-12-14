# 02: Khởi tạo cùng giao dịch

**What to build:** Service có thể lưu thay đổi nghiệp vụ và yêu cầu bắt đầu Saga trong cùng giao dịch cục bộ để worker chỉ phát lệnh khi thay đổi đã được xác nhận. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [01. Chạy Saga đầu tiên](01-chay-saga-dau-tien.md)

**Status:** resolved

- [x] Giữ giao dịch đang mở sau khi ghi dữ liệu mẫu và khởi tạo Saga. Worker ở kết nối khác chưa nhận việc và bên nhận chưa thấy lệnh.
- [x] Khi giao dịch thành công, bên gọi tra được cả dữ liệu mẫu và lần chạy. Worker nhận việc kể cả khi service dừng ngay sau khi giao dịch hoàn tất rồi khởi động lại.
- [x] Khi bên gọi hủy giao dịch hoặc việc ghi Saga thất bại, không còn dữ liệu mẫu, lần chạy hay lệnh đã phát.
- [x] Kiểm chứng các trường hợp trên qua `@common/saga` với giao dịch PostgreSQL và phiên giao dịch MongoDB thật.
