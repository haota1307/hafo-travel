# Đơn giản hóa producer Kafka bằng NestJS

**Status:** resolved

> Kết quả của đợt đánh giá trước. [Spec Kafka Transport](kafka-transport.md) thay thế phương án giữ KafkaJS trực tiếp và yêu cầu cả hai chiều chạy qua NestJS.

## Mục tiêu và phạm vi

### Vấn đề

Các service đã dùng `Transport.GRPC` cho yêu cầu cần kết quả ngay. Với **Sự kiện nghiệp vụ** và **Lệnh nghiệp vụ**, thư viện `@common/kafka` tự tạo producer KafkaJS, quản lý kết nối và gửi thông điệp. Nhóm phát triển muốn tận dụng NestJS để giảm phần hạ tầng phải bảo trì mà vẫn giữ các bảo đảm giao nhận của thư viện.

Một lỗi ở thời điểm báo gửi thành công có thể khiến Payment xóa sự kiện trước khi broker nhận được. Với nhật ký hệ thống, ngay cả khi broker đã nhận, Audit vẫn có thể ngừng hoạt động lâu hơn thời hạn lưu thông điệp. Hai luồng dùng chung producer nhưng có điều kiện hoàn tất Outbox khác nhau.

### Giải pháp

Sau khi thử nghiệm `ClientKafka` của `Transport.KAFKA`, dự án giữ producer KafkaJS trực tiếp theo [ADR 0009](../adr/0009-kafka-transport-boundary.md). Thư viện bổ sung bước kiểm tra broker trước khi báo producer đã phục hồi.

Giữ consumer KafkaJS, cách khởi động gRPC và API công khai hiện tại theo ADR 0006 và ADR 0009. Phạm vi tương thích gồm Payment trên `main` và luồng nhật ký hệ thống của Identity, Booking, Media, Payment và Audit.

### Câu chuyện người dùng

1. Là người bảo trì thư viện, tôi muốn biết NestJS thay thế được phần việc nào để tránh duy trì hai cơ chế quản lý producer.
2. Là lập trình viên ứng dụng, tôi muốn giữ cách đăng ký module đồng bộ và bất đồng bộ để nâng cấp thư viện mà không sửa module nghiệp vụ.
3. Là bên phát sự kiện, tôi muốn các nhóm nhận độc lập tiếp tục đọc cùng sự kiện để một nhóm gặp lỗi không ảnh hưởng nhóm khác.
4. Là bên gửi lệnh, tôi muốn giữ đúng nhóm chịu trách nhiệm để tránh thực hiện một yêu cầu nhiều lần ở các service khác nhau.
5. Là người viết handler, tôi muốn nhận đúng payload, key và metadata để xử lý được thông điệp từ cả producer cũ và mới.
6. Là người phụ trách Outbox, tôi muốn nhận lỗi khi chưa có xác nhận của broker để có thể gửi lại cùng định danh.
7. Là nhân viên đối soát, tôi muốn tra cứu được khoản tiền đã nhận khi Kafka gián đoạn để tiếp tục công việc mà không tạo lại giao dịch.
8. Là người xem nhật ký, tôi muốn một thay đổi chỉ xuất hiện một lần với thời điểm gốc dù Audit đã lưu nhưng thất lạc xác nhận.
9. Là người vận hành, tôi muốn xác nhận sai nguồn hoặc sai nội dung bị bỏ qua để giữ lại đúng sự kiện đang chờ.
10. Là người vận hành, tôi muốn phân biệt sự kiện bị từ chối vĩnh viễn với sự kiện thiếu xác nhận để xử lý bản lỗi mà không chặn các sự kiện hợp lệ.
11. Là người triển khai, tôi muốn gRPC vẫn phục vụ khi Kafka tùy chọn không kết nối được để các thao tác độc lập không bị gián đoạn.
12. Là người vận hành, tôi muốn phát hiện broker mất kết nối ngay cả khi chưa có thông điệp mới để đánh giá đúng tình trạng service.
13. Là người triển khai, tôi muốn giữ nguyên nhóm nhận và offset đã commit để nâng cấp từng service mà không phải đặt lại tiến độ đọc.
14. Là người vận hành, tôi muốn consumer chỉ nhận vẫn ghi được DLT để giữ thông điệp lỗi mà không cần bật gửi nghiệp vụ.
15. Là người xử lý sự cố, tôi muốn phát lại đúng bản ghi cho đúng nhóm để tránh lặp tác vụ của nhóm đã thành công.
16. Là người điều tra sự cố, tôi muốn nối log qua mã xử lý để lần theo một yêu cầu mà không làm lộ nội dung thông điệp.
17. Là người triển khai, tôi muốn ứng dụng dừng an toàn khi còn công việc đang chạy để lần khởi động sau tiếp tục được phần dang dở.

## Hành vi mong muốn

### Gửi sự kiện và lệnh

- Kiểm tra loại topic, phiên bản, key và DTO trước khi gửi. Cả sự kiện và lệnh đều gửi một chiều. Lệnh vẫn có một group chịu trách nhiệm. Bên gửi không đăng ký topic phản hồi.
- `publish()` và `sendCommand()` chỉ hoàn tất thành công khi broker xác nhận. Nếu mất kết nối, hết thời hạn hoặc thiếu topic, trả lỗi cho bên gọi. Mất xác nhận có thể xảy ra sau khi broker đã ghi thông điệp.
- Khi gửi lại, giữ `messageId` do nguồn cấp, key và `processId`. Service xử lý tiếp tục chống trùng bằng định danh thông điệp và khóa nghiệp vụ. Không tự lặp thao tác có tác dụng phụ khi chưa rõ kết quả.

### Outbox và xác nhận của Audit

Thay đổi nghiệp vụ và mục chờ được lưu trong cùng giao dịch. Nếu lưu mục chờ thất bại, giao dịch hoàn tác. Khi Kafka tắt hoặc gián đoạn, giao dịch đã lưu vẫn có hiệu lực.

| Tình huống                                             | Kết quả tại nguồn                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Payment phát sự kiện thanh toán                        | Chỉ xóa mục trong `payment_outbox` sau xác nhận của broker. Nếu mất xác nhận, gửi lại cùng ID.                |
| Broker đã nhận `audit.event.submitted.v1`              | Giữ mục trong `audit_outbox` và lên lịch gửi lại nếu thiếu xác nhận của Audit.                                |
| Audit gửi `stored` hợp lệ qua `audit.event.receipt.v1` | Xóa đúng mục chờ. Xác nhận trùng hoặc không khớp không làm thay đổi mục khác.                                 |
| Audit đã lưu nhưng mất xác nhận                        | Nguồn gửi lại cùng sự kiện. Audit xác nhận lại và chỉ giữ một mục nhật ký.                                    |
| Audit trả `invalid` hoặc `conflict` hợp lệ             | Giữ bản lỗi, cảnh báo và ngừng tự gửi mục đó. Bản đã lưu không bị ghi đè. Các mục hợp lệ tiếp tục được xử lý. |

Với nhật ký, giữ `messageId` của sự kiện gửi đi bằng `eventId`, key là mã đối tượng, giữ nội dung, thời điểm nghiệp vụ và `processId` gốc. Nguồn đối chiếu bên phát xác nhận là Audit, service nguồn, `eventId`, `causationId`, `processId`, key và mã băm nội dung trước khi xử lý kết quả. Khi thiếu xác nhận, giữ chính sách tăng thời gian chờ đến 60 giây có độ lệch ngẫu nhiên, cảnh báo sau 10 lần thất bại liên tiếp và tiếp tục thử.

### Mất kết nối và phục hồi

- Khi tắt Kafka, không mở kết nối. Khi Kafka tùy chọn gặp sự cố tạm thời, gRPC vẫn khởi động và phục vụ chức năng độc lập. Khi Kafka bắt buộc không kết nối được lúc khởi động, báo lỗi khởi động.
- Health phản ánh việc mất và phục hồi kết nối kể cả khi producer nhàn rỗi. Giữ các trạng thái theo từng vai trò và giá trị `ready` theo chính sách bắt buộc hoặc tùy chọn. Tự kết nối lại sau lỗi tạm thời, tránh thử vô hạn với cấu hình hoặc thông tin xác thực sai.
- Giữ riêng retry kết nối, retry handler và lịch gửi lại của Outbox. Khi dừng, chờ công việc đang chạy trong thời hạn hiện có, giữ tín hiệu hủy và không commit vượt qua thông điệp chưa xử lý xong.

## Quyết định triển khai

- Bản thử nghiệm dùng `ClientsModule.registerAsync()` với `Transport.KAFKA` và `producerOnlyMode`. NestJS tạo và đóng producer, nhưng thư viện vẫn quản lý health và lịch kết nối lại. Việc đăng ký thêm client, đồng bộ cấu hình và chuyển kết quả `emit()` thành Promise khiến phương án này chưa giảm công bảo trì.
- Producer nghiệp vụ, DLT và Replay dùng chung cấu hình KafkaJS về idempotence, `acks: -1`, phân vùng theo key và tắt tự tạo topic. Lệnh và Audit Receipt đều gửi một chiều.
- Thư viện tạo producer ghi DLT khi cần và dùng lại đến khi ứng dụng dừng, kể cả ở chế độ chỉ nhận. Mỗi lần Replay mở và đóng producer riêng.
- Thư viện gọi `admin.describeCluster()` định kỳ cả khi producer nhàn rỗi. Khi kết nối lại, thư viện chỉ báo phục hồi sau khi cả `producer.connect()` và `admin.describeCluster()` thành công.
- Giữ nguyên bootstrap `Transport.GRPC`. Thư viện tiếp tục tìm `@KafkaEvent()` và `@KafkaCommand()` trong các provider qua `DiscoveryService`, từ chối handler trùng cho cùng topic và group.
- Giữ KafkaJS trực tiếp cho consumer dùng `eachBatch`, quản lý offset, Admin API, khởi tạo vị trí đọc `LATEST`, Kafka Init và Replay thủ công.

## Quyền và contract liên quan

- Giữ `KafkaModule.forRoot()`, `forRootAsync()`, `KafkaService`, `KafkaMessageContext`, `KafkaHealthService` và `KafkaReplayService`. Giữ kiểm tra kiểu payload theo topic khi biên dịch và validation hai đầu khi chạy.
- Giữ các chế độ `PRODUCER`, `CONSUMER` và `BOTH`. Producer nghiệp vụ không mở consumer phụ. Giữ nguyên `clientId`, `groupId` và trường `source` của service, tránh hậu tố mặc định của NestJS làm đổi định danh.
- Giữ tên topic, phiên bản, envelope JSON, kiểu mã hóa key, cách chọn partition và các trường liên kết `correlationId`, `causationId` khi có. Bên nhận cũ và mới phải đọc được dữ liệu tương thích. Giữ producer idempotent, `acks: -1` và tắt tự tạo topic.
- Duy trì TLS, SASL, timeout, retry và quy tắc che dữ liệu trong log. Không đổi quyền, API HTTP, proto gRPC, schema lưu trữ hoặc cấu hình bắt buộc của các service.

## Kiểm chứng

Điểm kiểm thử chính là API công khai của `@common/kafka` trong ứng dụng NestJS thử nghiệm với Kafka thật. Dùng lại bộ kiểm thử của thư viện với topic và group riêng. Đối chiếu thông điệp nhận được, lỗi bên gọi, tiến độ sau khi khởi động lại, DLT, lịch sử Replay, health và log. Không ràng buộc kiểm thử với thứ tự gọi hàm nội bộ của NestJS hay KafkaJS.

Kiểm tra điều kiện xóa Outbox tại service sở hữu dữ liệu, nơi kiểm thử thư viện không quan sát được kết quả nghiệp vụ. Dùng lại ca phục hồi Payment Outbox trên PostgreSQL, ca mất xác nhận và hết thời hạn lưu thông điệp của Identity trên MongoDB cùng các ca giao nhận của Booking, Media và Payment. Tra cứu nhật ký qua BFF và gRPC để đối chiếu số mục và thời điểm gốc. Mô phỏng riêng mất xác nhận của broker và mất xác nhận của Audit.

[Ticket 07](../.scratch/kafka-producer/issues/07-nghiem-thu-va-chot-kien-truc.md) ghi kết quả theo từng tiêu chí, phiên bản và phạm vi các ca kiểm tra tạm. Broker thử nghiệm dùng kết nối không mã hóa nên chưa kiểm chứng bắt tay TLS.

## Tiêu chí nghiệm thu

- [x] Có đối chiếu trách nhiệm bảo trì trước và sau. Lựa chọn producer được giải thích theo ADR 0009, kể cả trường hợp giữ KafkaJS.
- [x] Hai cách đăng ký module và ba chế độ hoạt động giữ nguyên API. Chế độ chỉ gửi không cần group, không đăng ký consumer hoặc topic phản hồi. Tắt Kafka không mở kết nối.
- [x] Sự kiện và lệnh hợp lệ đến đúng group, giữ key, partition theo key, metadata và nguồn. Payload sai kiểu bị chặn khi biên dịch. Dữ liệu sai khi chạy không vào nghiệp vụ.
- [x] Bên nhận hiện có đọc được thông điệp từ producer được chọn. Khi khởi động lại, group tiếp tục từ offset đã commit. Dữ liệu cũ và mục Outbox còn chờ vẫn được xử lý đúng định danh.
- [x] Khi broker chưa xác nhận, bên gọi không nhận kết quả thành công. Worker nhận được lỗi nếu gửi thất bại. Khi thiếu topic, ứng dụng không tự tạo topic.
- [x] Khi Kafka là phụ thuộc tùy chọn, gRPC vẫn phục vụ dù broker mất kết nối trước hoặc sau khởi động. Health phản ánh gián đoạn cả khi không gửi tin. Khi broker phục hồi, giao nhận tự tiếp tục. Nếu Kafka là phụ thuộc bắt buộc và broker không khả dụng, ứng dụng báo lỗi khởi động.
- [x] Với lỗi tạm thời an toàn, mặc định handler chạy tối đa bốn lượt kể cả lần đầu. Partition khác vẫn tiến lên. Khi ghi DLT thất bại hoặc áp dụng `PAUSE_PARTITION`, thông điệp sau không vượt qua vị trí lỗi.
- [x] Chế độ chỉ nhận ghi được DLT và chỉ commit sau khi xử lý thành công hoặc broker xác nhận DLT. Replay đúng bản ghi chỉ tới group yêu cầu đã bật nhận Replay, giữ ID, key, mã xử lý và lịch sử.
- [x] Payment vẫn tra cứu được kết quả sau khi khởi động lại lúc Kafka gián đoạn. Khi phục hồi, Outbox gửi lại cùng ID, không tạo thêm giao dịch và chỉ xóa mục sau xác nhận của broker.
- [x] Với nhật ký, ghi mục chờ thất bại làm hoàn tác thay đổi. Sau khi broker xác nhận, nguồn vẫn giữ mục chờ. Nếu mất xác nhận của Audit hoặc Audit dừng quá thời hạn lưu ở broker, sau phục hồi chỉ có một mục với thời điểm gốc. Chỉ `stored` hợp lệ mới xóa mục chờ.
- [x] Receipt sai nguồn, mã liên kết, key hoặc digest không xóa mục chờ. Thiếu xác nhận đến lần thứ mười có cảnh báo và vẫn gửi lại. Từ chối vĩnh viễn giữ bản lỗi và không chặn sự kiện hợp lệ tiếp theo.
- [x] Dừng giữa chừng không làm mất thông điệp chưa hoàn tất. Khi giao lại sau khi đã ghi nghiệp vụ, kết quả không bị nhân đôi. Log truy vết được theo mã xử lý và không lộ payload, token hoặc thông tin xác thực.

## Ngoài phạm vi

- Chuyển consumer sang `ServerKafka`, tự xây transport mới, thay đổi cách khởi động gRPC hoặc dùng Kafka cho RPC.
- Thay đổi nghiệp vụ Payment, Audit, Saga, chính sách chống trùng, cơ chế lưu Outbox hoặc thêm đường ghi nhật ký dự phòng qua gRPC.
- Tích hợp nhánh nhật ký hệ thống vào `main`, bật nhận Replay cho các ứng dụng Audit, đổi hạ tầng broker hoặc thêm công cụ vận hành.

## Ghi chú

Spec Kafka đã nghiệm thu tiếp tục quy định các bảo đảm giao nhận. ADR 0004, 0006, 0007 và 0009 quy định trách nhiệm thử lại, chống trùng, giao tiếp và thanh toán. Spec `system-audit-logs` và ADR 0008 tại `origin/feat/system-audit-logs` (commit `8208478`) là căn cứ kiểm tra tương thích Audit Receipt. Các ca này cần phiên bản có luồng nhật ký qua Kafka. Kết quả trên `main` riêng lẻ chưa đủ để xác nhận chúng.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi về hành vi nghiệp vụ.
