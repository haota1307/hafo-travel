# 06: Thử lại an toàn

**What to build:** Service có thể tự phục hồi sau lỗi tạm thời của một bước an toàn với khoảng chờ tăng dần và giới hạn riêng cho từng bước. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [01. Chạy Saga đầu tiên](01-chay-saga-dau-tien.md)

**Status:** resolved

- [x] Mặc định gọi tối đa ba lần tính cả lần đầu. Hai lỗi tạm thời rồi thành công cho kết quả thành công, không phát sinh lần thứ tư. Khi lỗi kéo dài, dừng đúng giới hạn.
- [x] Thay đổi số lần thử của bước hoặc đặt thời hạn ngắn hơn lịch thử tiếp theo. Không có lần gọi vượt giới hạn hay thời hạn và chỉ một tầng chịu trách nhiệm thử lại.
- [x] Các lần thử dùng lại khóa của cùng lệnh. Sau khởi động lại, số lượt đã dùng và lịch thử vẫn có hiệu lực. Lệnh của lần chạy độc lập có khóa khác.
- [x] Lỗi đã xác nhận là vĩnh viễn hoặc lệnh chưa bảo đảm an toàn không bị tự gọi lại. Mất phản hồi không được coi là bằng chứng thất bại.
- [x] Dùng đồng hồ kiểm thử và bên nhận mô phỏng để đối chiếu thời điểm, số lần và khóa lệnh qua `@common/saga` trên PostgreSQL và MongoDB thật.
