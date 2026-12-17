# Giữ KafkaJS trực tiếp cho producer và consumer

> Quyết định lịch sử. [ADR 0010](0010-nestjs-kafka-transport.md) đã thay thế lựa chọn tích hợp này cho cả producer và consumer.

[ADR 0006](0006-kafka-messaging.md) quy định khi nào dùng gRPC, khi nào dùng Kafka và các bảo đảm giao nhận. ADR này chốt cách tích hợp Kafka với NestJS sau khi [đánh giá producer](../specs/kafka-producer.md). Thư viện `@common/kafka` tiếp tục dùng KafkaJS trực tiếp. Ứng dụng giữ nguyên cách khởi động gRPC, đăng ký module và khai báo handler.

## Vì sao giữ consumer KafkaJS

Khi thông điệp ở một partition gặp lỗi tạm thời, thư viện phải thử lại đúng thông điệp đó trong khi các partition khác vẫn chạy. Nếu ghi DLT thất bại, thư viện phải giữ nguyên offset để có thể đọc lại sau khi khởi động lại. Với `eachBatch`, thư viện kiểm soát cả vị trí đọc trong bộ nhớ và thời điểm commit với broker.

`ServerKafka` của NestJS 12.4.2 dùng `eachMessage`. Khi callback trả về thành công, KafkaJS có thể tiến tới thông điệp kế tiếp ngay cả khi đã tắt tự động commit. Dự án tiếp tục dùng KafkaJS trực tiếp cho consumer, quản lý offset, truy cập Admin API và phát lại thủ công. Đổi lại, thư viện vẫn tự tìm handler trong các provider và kiểm tra mỗi cặp topic và group chỉ có một handler.

## Xác nhận gửi và hoàn tất Outbox

`publish()` và `sendCommand()` đều gửi một chiều và chờ broker xác nhận. Consumer của phiên bản trước vẫn đọc được cùng key và envelope JSON. Khi nâng cấp từng service, giữ nguyên `clientId` và `groupId` để bảo toàn nguồn thông điệp và tiến độ đọc.

Service sở hữu Outbox quyết định khi nào hoàn tất một mục. [Payment](0007-payment-reconciliation.md) có thể xóa mục trong `payment_outbox` sau khi broker xác nhận. Với [nhật ký hệ thống](https://github.com/haota1307/hafo-travel/blob/8208478/documents/adr/0008-system-audit-logs.md), nguồn chỉ xóa mục trong `audit_outbox` khi nhận xác nhận `stored` hợp lệ từ Audit. Nếu mất xác nhận, nguồn gửi lại cùng sự kiện và Audit xác nhận lại mà không ghi trùng.

## Kết quả thử nghiệm producer

Trên Kafka 4.1.2, KafkaJS 2.2.4 và `ClientKafka` của NestJS 12.4.2 đều đạt ba ca sau khi bổ sung kiểm tra kết nối cho `ClientKafka`. [Ứng dụng chỉ gửi](../../server/libs/kafka/tests/kafka-configuration.spec.ts) chuyển được sự kiện có key đến handler mà không cần `groupId` hay topic phản hồi. Khi [thiếu topic](../../server/libs/kafka/tests/kafka-event.spec.ts), `publish()` trả lỗi. Khi ngắt toàn bộ kết nối, [producer bắt buộc](../../server/libs/kafka/tests/kafka-health.spec.ts) giữ `ready: false` cho đến khi phục hồi.

| Trách nhiệm | KafkaJS trực tiếp                                                                                                      | Thử nghiệm với NestJS 12.4.2                                                                                                                                                           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Đăng ký     | Tạo producer từ client KafkaJS dùng chung.                                                                             | `ClientsModule.registerAsync()` tạo `ClientKafka` với `Transport.KAFKA`, `producerOnlyMode: true` và `postfixId: ''`. Phải cấp cùng cấu hình cho client KafkaJS của consumer và Admin. |
| Kết nối     | `KafkaConnection` gọi `producer.connect()` khi khởi động và khi thử lại. Admin kiểm tra định kỳ khi producer nhàn rỗi. | NestJS khởi tạo producer và dọn kết nối chưa hoàn tất. Thư viện vẫn quản lý khởi động tùy chọn hoặc bắt buộc, phân loại lỗi, lịch thử lại và kiểm tra Admin.                           |
| Gửi         | Chờ `producer.send()` với `acks: -1`.                                                                                  | Cấu hình `send.acks` bằng `-1`, dùng `lastValueFrom(client.emit(topic, { key, value }))` để chờ xác nhận và nhận lỗi. Thư viện vẫn kiểm tra DTO, tạo envelope và ghi log.              |
| Dừng        | Chờ thao tác kết nối đang chạy rồi ngắt producer và Admin.                                                             | NestJS tự đóng producer. Thư viện vẫn phải dừng hẹn giờ, chờ thao tác kết nối và đóng Admin.                                                                                           |

Hai tình huống cho thấy chỉ gọi `connect()` khi thử lại chưa đủ để xác nhận broker đã phục hồi.

- Khi ngắt toàn bộ kết nối, bản thử nghiệm ban đầu của `ClientKafka.connect()` dùng lại kết quả khởi tạo. Sau 250 ms kể từ khi phát hiện gián đoạn, ứng dụng báo `ready: true` dù vẫn mất kết nối. Gọi thêm `admin.describeCluster()` khi thử lại đã khắc phục lỗi này.
- KafkaJS trực tiếp đạt ca trên ngay từ đầu. Trong ca bổ sung, kết nối cũ vẫn mở nhưng broker từ chối kết nối mới. Producer có thể dùng lại socket cũ và báo phục hồi quá sớm. Sau lỗi, [KafkaConnection](../../server/libs/kafka/src/lib/kafka-connection.ts) nay chờ `admin.describeCluster()` thành công trước khi báo producer đã kết nối lại.

Thư viện vẫn cần KafkaJS để ghi DLT cả ở chế độ chỉ nhận và để Replay thủ công. Producer ghi DLT được tạo khi cần và dùng lại đến lúc ứng dụng dừng. Mỗi lần Replay mở và đóng producer riêng. Cả hai dùng chung [cấu hình gửi](../../server/libs/kafka/src/lib/kafka-producer-options.ts) với producer nghiệp vụ.

NestJS có thể tạo và đóng producer nghiệp vụ, nhưng thư viện vẫn phải quản lý health, lịch kết nối lại và hai vòng đời trên. Đăng ký thêm client, đồng bộ cấu hình và chuyển kết quả `emit()` thành Promise làm tăng phần tích hợp. Vì vậy dự án giữ một cách gửi qua KafkaJS.
