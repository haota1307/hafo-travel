# 01: Chạy Saga đầu tiên

**What to build:** Service có thể đăng ký một quy trình TypeScript gồm một bước trả kết quả ngay, chạy qua module NestJS và xem kết quả bằng mã lần chạy. [Spec Saga](../../../specs/saga.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Đăng ký định nghĩa có tên, phiên bản, đầu vào và kết quả có kiểu rõ ràng. Bước khai báo thời hạn và cách xử lý khi chưa rõ kết quả.
- [x] Chọn một kho lưu trữ khi đăng ký và chủ động bật worker. Qua giao diện nội bộ, bắt đầu một lần chạy, nhận mã và tra lại đúng phiên bản, bước đã thực hiện cùng kết quả thành công của quy trình mẫu.
- [x] Dừng module và mở lại trên cùng kho. Truy vấn bằng mã cũ vẫn thấy tiến độ đã lưu, bước đã hoàn tất không phát thêm lệnh.
- [x] Chạy cùng kiểm thử qua `@common/saga` trên PostgreSQL và MongoDB thật có hỗ trợ giao dịch, dùng bên nhận lệnh mô phỏng. Dùng lại điểm kiểm thử này cho các ticket sau.
- [x] Khi chưa đăng ký module, các ứng dụng hiện có không bật worker Saga, không tạo bảng, collection hay chỉ mục và không thay đổi luồng Outbox.
