# 03: Cấu hình chế độ hoạt động

**What to build:** Ứng dụng chọn chỉ gửi, chỉ nhận hoặc cả hai và lấy cấu hình từ môi trường hoặc dependency của NestJS. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 02

**Status:** resolved

- [x] `KafkaConfiguration` cung cấp `KAFKA_CONFIG` theo quy ước dự án. Kiểm tra brokers, timeout và retry. Có cấu hình mẫu, mặc định tắt và không mở kết nối khi tắt.
- [x] Kiểm thử cả `forRoot()` và `forRootAsync()` với provider cấu hình. Khi bật, mặc định `BOTH` gửi và nhận được sự kiện.
- [x] `PRODUCER` gửi được khi không có group. `CONSUMER` nhận được khi ứng dụng không đăng ký producer nghiệp vụ.
- [x] Broker sai định dạng hoặc thiếu group khi bật nhận làm khởi động thất bại với thông báo chỉ rõ cấu hình cần sửa.
