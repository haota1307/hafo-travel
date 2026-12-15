# 07: Quản lý offset và phục hồi consumer

**What to build:** Consumer khởi động lại từ tiến độ đã ghi và nhận lại công việc chưa hoàn tất. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 06

**Status:** resolved

- [x] Group chưa có offset mặc định đọc từ `EARLIEST`. Kiểm thử `LATEST` chỉ nhận thông điệp mới sau khi group sẵn sàng. Khi đã có offset hợp lệ, cả hai tiếp tục từ vị trí đó.
- [x] Tắt auto commit. Thư viện quản lý offset, handler không tự commit. Giữ một handler chưa hoàn tất và xác minh vị trí đọc không vượt qua nó.
- [x] Trên Kafka thật, dừng consumer trước khi commit rồi mở lại cùng group. Công việc chưa commit được giao lại, công việc đã commit không chạy lại. Kiểm chứng tiến độ riêng giữa các partition.
