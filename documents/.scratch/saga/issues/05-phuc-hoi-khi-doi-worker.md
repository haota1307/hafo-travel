# 05: Phục hồi khi đổi worker

**What to build:** Khi một tiến trình dừng hoặc mất quyền xử lý, tiến trình khác tiếp tục từ tiến độ đã lưu mà không cho kết quả cũ ghi đè kết quả mới. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [04. Chạy tuần tự có điều kiện](04-chay-tuan-tu-co-dieu-kien.md)

**Status:** resolved

- [x] Dừng sau khi đã ghi nhận bước đầu thành công. Worker mới tiếp tục đúng bước còn lại, không phát lại lệnh đã ghi nhận hoàn tất hay chạy bước đã bỏ qua.
- [x] Cho hai worker cùng nhận công việc đến hạn. Chỉ worker còn quyền xử lý mới được ghi kết quả và cho phép chuyển bước.
- [x] Giữ phản hồi của worker cũ đến khi worker mới tiếp quản một bước an toàn và đã ghi kết quả. Trả phản hồi cũ rồi xác nhận tiến độ và kết quả mới vẫn nguyên vẹn.
- [x] Nếu worker dừng khi lệnh có thể đã thực hiện, không mặc nhiên coi lệnh thất bại hoặc phát lại thao tác thiếu bảo đảm chống trùng.
- [x] Dùng hai phiên `@common/saga` trên cùng kho và bên nhận mô phỏng để tái hiện gián đoạn trên cả PostgreSQL và MongoDB thật.
