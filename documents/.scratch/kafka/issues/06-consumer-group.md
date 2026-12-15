# 06: Phân phối message theo Consumer Group

**What to build:** Các service nhận sự kiện độc lập, còn các instance cùng nhóm chia nhau xử lý partition. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 02

**Status:** resolved

- [x] Trên Kafka thật, hai group nhận cùng sự kiện. Hai instance cùng group được phép đăng ký cùng handler và chia nhau các partition khi đã ổn định.
- [x] Mặc định một group cho mỗi service. Trong một ứng dụng, hai handler cùng topic và group chặn khởi động. Hai group khác nhau có thể xử lý cùng sự kiện độc lập.
- [x] Bắt buộc key theo ID đối tượng nghiệp vụ. Từ chối gửi thiếu key. Với cấu hình partition ổn định, nhiều cập nhật cùng key trên cùng topic đến đúng thứ tự trong một partition.
