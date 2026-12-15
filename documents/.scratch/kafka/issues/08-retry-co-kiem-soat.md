# 08: Retry có kiểm soát

**What to build:** Handler có thể thử lại lỗi tạm thời an toàn mà vẫn giữ thứ tự trên partition và không chặn các partition khác. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 07

**Status:** resolved

- [x] Thử lỗi tạm thời rồi thành công và lỗi kéo dài. Mặc định tối đa 4 lượt kể cả lần đầu, thời gian chờ bắt đầu 1 giây, nhân đôi, giới hạn 30 giây và có jitter. Cho phép cấu hình theo handler.
- [x] Phân biệt retry xử lý với retry kết nối. Không tự lặp lại thao tác có tác dụng phụ khi chưa rõ kết quả, lỗi chưa phân loại hoặc dữ liệu không hợp lệ.
- [x] Trong lúc chờ, duy trì heartbeat, không commit vượt vị trí lỗi. Kiểm thử thông điệp kế tiếp cùng partition phải chờ trong khi partition khác vẫn tiến triển.
- [x] Khi thành công mới ghi tiến độ. Khi hết lượt, dừng retry và giữ offset cho đến khi có kết quả xử lý lỗi an toàn.
