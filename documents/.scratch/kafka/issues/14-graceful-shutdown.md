# 14: Graceful Shutdown

**What to build:** Ứng dụng dừng nhận việc mới, chờ việc đang chạy trong giới hạn rồi đóng kết nối an toàn. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 07

**Status:** resolved

- [x] Khi đóng ứng dụng NestJS, handler đang chạy có thể hoàn tất trong thời hạn. Không bắt đầu xử lý thông điệp mới trong lúc dừng.
- [x] Mặc định chờ tối đa 30 giây, cho phép điều chỉnh. Khi hết hạn, handler nhận được tín hiệu hủy qua `AbortSignal` và ứng dụng kết thúc mà không chờ vô hạn.
- [x] Kiểm thử trên Kafka thật cả hoàn tất đúng hạn và quá hạn. Sau khi mở lại cùng group, chỉ các thông điệp chưa commit được giao lại. Không commit vượt việc dang dở trên từng partition.
