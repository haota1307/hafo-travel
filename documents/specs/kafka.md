# Thư viện Kafka dùng chung

**Status:** resolved

## Mục tiêu và phạm vi

### Vấn đề

Khi Payment xác nhận đã thu tiền, Booking cần hoàn tất đơn và Notification cần báo cho khách. Nếu Notification gặp lỗi, người vận hành cần gửi lại thông báo mà không khiến Booking xác nhận đơn lần nữa. Nếu Payment mất kết nối sau khi thu tiền, bên gọi cần phân biệt việc chưa nhận được phản hồi với việc thanh toán bị từ chối.

Hiện các service đã có gRPC cho yêu cầu cần kết quả ngay, Outbox để lưu yêu cầu cần gửi và Saga để điều phối quy trình. Lập trình viên còn thiếu một cách dùng chung để chuyển sự kiện và lệnh bất đồng bộ, theo dõi tiến độ từng bên nhận và phục hồi khi có sự cố.

### Giải pháp

Xây dựng thư viện NestJS `@common/kafka` theo ADR 0006. Service gửi lệnh cho một bên chịu trách nhiệm hoặc phát sự kiện cho nhiều bên xử lý độc lập. Thư viện quản lý kết nối, kiểm tra thông điệp, theo dõi vị trí đọc và hỗ trợ phát lại có chọn lọc. Đợt đầu nghiệm thu qua Kafka thật và các service mô phỏng trước khi đưa vào ứng dụng.

### Câu chuyện người dùng

1. Là lập trình viên, tôi muốn bật Kafka riêng trên máy phát triển để các công việc khác vẫn dùng được môi trường hiện tại.
2. Là lập trình viên, tôi muốn chạy lại công cụ khởi tạo topic để bổ sung topic thiếu mà vẫn giữ dữ liệu đang có.
3. Là lập trình viên, tôi muốn đăng ký Kafka một lần trong NestJS để các module nghiệp vụ dùng chung cấu hình.
4. Là người phụ trách một service, tôi muốn chọn chỉ gửi, chỉ nhận hoặc cả hai để chỉ mở các kết nối cần thiết.
5. Là người gửi lệnh nghiệp vụ, tôi muốn xác định bên chịu trách nhiệm để tránh nhiều service cùng thực hiện một yêu cầu.
6. Là người phát sự kiện nghiệp vụ, tôi muốn mỗi bên quan tâm nhận sự kiện độc lập để một bên gặp lỗi không làm gián đoạn bên khác.
7. Là lập trình viên, tôi muốn phát hiện payload sai kiểu khi viết code và dữ liệu sai khi chạy để tránh đưa dữ liệu lỗi vào nghiệp vụ.
8. Là người duy trì contract, tôi muốn cho phép bổ sung trường tương thích và chạy song song hai phiên bản khi cần để nâng cấp từng service.
9. Là người viết consumer, tôi muốn đăng ký handler bằng decorator và đọc metadata khi cần để tập trung vào nghiệp vụ.
10. Là người vận hành, tôi muốn phát hiện handler trùng khi khởi động để tránh thực hiện lại một tác vụ đã thành công.
11. Là người phụ trách xử lý đơn, tôi muốn các cập nhật cùng đơn được đọc đúng thứ tự trong một partition để tránh ghi đè trạng thái mới.
12. Là người triển khai consumer mới, tôi muốn chọn đọc dữ liệu còn lưu hoặc chỉ nhận dữ liệu mới để phù hợp với mục đích của nhóm nhận.
13. Là người vận hành, tôi muốn nhiều instance chia nhau xử lý và tiếp tục từ tiến độ đã lưu để có thể khởi động lại service.
14. Là người phát triển luồng thanh toán, tôi muốn nhận diện cùng một lệnh khi được giao lại để không thu tiền hai lần.
15. Là người phụ trách Booking, tôi muốn phân biệt từ chối thanh toán với mất phản hồi để chỉ nhả chỗ khi đã xác định kết quả.
16. Là người viết handler, tôi muốn giới hạn số lần thử lại thao tác an toàn để phục hồi sau lỗi tạm thời mà không gây quá tải.
17. Là người vận hành, tôi muốn cô lập thông điệp lỗi để các thông điệp độc lập vẫn được xử lý.
18. Là người phụ trách quy trình cần đúng thứ tự, tôi muốn tạm dừng partition lỗi để thông điệp sau không vượt qua thông điệp trước.
19. Là người vận hành, tôi muốn phát lại riêng cho nhóm gặp lỗi và xem lịch sử phát lại để không ảnh hưởng nhóm đã thành công.
20. Là người điều tra sự cố, tôi muốn nối log HTTP, gRPC và Kafka theo cùng mã xử lý để tìm chặng gặp lỗi mà không cần xem dữ liệu khách hàng.
21. Là người vận hành, tôi muốn phân biệt Kafka bị tắt, mất kết nối và cấu hình sai để chọn cách khắc phục phù hợp.
22. Là người triển khai ứng dụng, tôi muốn dừng nhận việc mới và chờ việc đang chạy trong thời hạn cho phép để không bỏ sót việc dang dở.
23. Là người quản trị hạ tầng, tôi muốn cấu hình mã hóa và xác thực theo môi trường để bảo vệ kết nối mà không sửa mã nghiệp vụ.
24. Là lập trình viên tích hợp Saga, tôi muốn chạy ví dụ giữ chỗ và thanh toán trên Kafka thật để kiểm chứng cả hoàn tất lẫn hoàn tác trước khi tích hợp sản phẩm.

## Hành vi mong muốn

### Hạ tầng và cấu hình

- Docker Compose khởi động Kafka và Kafka Init mặc định trong project `backend-provider` trên mạng `backend-nw`. Một broker Apache Kafka chạy KRaft và lưu dữ liệu trong volume riêng. Máy phát triển truy cập broker qua cổng 9092. Kafbat UI dùng profile `kafbat-ui` và chỉ mở cổng 8080 khi được bật riêng.
- Khai báo `KafkaConfiguration` trong thư viện cấu hình chung, đọc `KAFKA_CONFIG` theo quy ước dự án. Mặc định tắt Kafka. Khi bật, kiểm tra brokers, timeout, retry và cấu hình xác thực. Local dùng mạng giới hạn. Hỗ trợ TLS, SASL PLAIN qua TLS và SCRAM-SHA-256/512. Mỗi ứng dụng chọn client ID, group và chế độ gửi, nhận hoặc cả hai.
- Dùng chung danh sách khai báo topic cho Kafka Init và `npm run kafka:init`. Chỉ tạo topic còn thiếu, bao gồm DLT và replay theo group. Báo sai lệch mà không tự sửa hoặc xóa topic. Local mặc định 3 partition, 1 replica, 1 replica đồng bộ tối thiểu, cleanup policy `delete`. Giữ event và command 7 ngày, DLT 30 ngày. Cho phép cấu hình riêng. Khi đủ broker, khuyến nghị production dùng 3 replica và tối thiểu 2 replica đồng bộ.
- Khi tắt Kafka, thư viện không mở kết nối. Khi bật, cấu hình broker sai định dạng, thiếu group khi nhận hoặc trùng handler cho cùng cặp topic và group trong một ứng dụng sẽ chặn khởi động. Lỗi xác thực phải được báo rõ và không thử lại vô hạn. Nếu thiếu topic, báo lỗi và chờ khởi tạo. Khi broker gián đoạn, tự kết nối lại.

### Gửi và nhận

- Đăng ký `KafkaModule.forRoot()` hoặc `forRootAsync()` một lần ở module gốc. Mặc định bật cả hai chiều khi dùng Kafka. Hỗ trợ chỉ gửi hoặc chỉ nhận. Tự tìm handler `@KafkaEvent()` và `@KafkaCommand()` qua `DiscoveryService`.
- `KafkaService.publish()` và `sendCommand()` kiểm tra kiểu payload theo topic. Dùng DTO với `class-validator` ở hai đầu. Handler nhận payload và có thể đọc `KafkaMessageContext` gồm metadata, topic, partition, offset và key. Chỉ thư viện được commit offset.
- Group mới chưa có offset mặc định đọc từ thông điệp sớm nhất còn lưu (`EARLIEST`). Có thể chọn `LATEST` nếu chỉ cần thông điệp mới. Khi có offset hợp lệ đã commit, tiếp tục từ vị trí đó.
- Giữ nguyên `messageId` qua các lần gửi lại, retry, DLT và replay. Dùng lại ID đã lưu trong Outbox nếu có. Chỉ tạo ID mới cho thông điệp mới.

### Xử lý lỗi và dừng ứng dụng

- Với lỗi tạm thời có thể thử lại an toàn, mặc định thử tối đa 4 lượt kể cả lần đầu, chờ từ 1 giây, nhân đôi đến tối đa 30 giây và thêm độ lệch ngẫu nhiên. Cho phép chỉnh theo handler. Tách thử lại kết nối khỏi thử lại nghiệp vụ. Duy trì heartbeat khi chờ.
- Khi dữ liệu không hợp lệ, bỏ qua handler nghiệp vụ và không retry. Với lỗi không thể thử lại hoặc đã hết lượt, mặc định dùng `DEAD_LETTER`. Chỉ tiếp tục sau khi ghi DLT thành công. Handler yêu cầu thứ tự nghiêm ngặt có thể chọn `PAUSE_PARTITION` để dừng riêng partition lỗi và giữ offset. Không tự phát lại vô hạn.
- DLT riêng cho từng nhóm có tên theo mẫu `<topic>.<groupId>.dlt`, lưu thông điệp gốc cùng topic, group, partition, offset, ID nếu có, số lượt xử lý, mã lỗi và thời điểm lỗi. Replay thủ công theo topic DLT, partition và offset, giữ key và `processId`, ghi lịch sử và chỉ gửi cho group cần xử lý.
- Từ chối thanh toán là kết quả nghiệp vụ hợp lệ. Handler ghi nhận kết quả và lưu bền vững sự kiện phản hồi hoặc gửi thành công trước khi kết thúc. Nếu chưa rõ đã thu tiền hay chưa, đối soát trước khi thực hiện lại.
- Trong ví dụ Saga, service nghiệp vụ liên kết `runId`, `step`, `commandKey` và `signalToken` với yêu cầu thanh toán rồi chuyển kết quả cho Saga qua `signal()`. Giữ cách Saga xử lý tín hiệu đến sớm, trễ, trùng hoặc mâu thuẫn. Kafka không tự quyết định hoàn tác.
- Khi dừng, ngừng nhận việc mới và chờ handler đang chạy tối đa 30 giây theo mặc định. Cho phép chỉnh thời hạn và hỗ trợ `AbortSignal`. Chỉ commit đến vị trí đã xử lý xong, không vượt qua thông điệp còn dang dở, rồi ngắt kết nối.

### Theo dõi

- Ghi log tập trung theo metadata. Ghi DEBUG cho gửi và nhận thành công, INFO cho kết nối và replay, WARN cho retry, ERROR cho mất kết nối và chuyển DLT. Log giữ nguyên UUID v4 và ghi giá trị băm SHA-256 cho `messageId` và `processId` có định dạng khác. Loại bỏ payload, thông tin xác thực và dữ liệu khách hàng khỏi log.
- `KafkaHealthService.check()` trả trạng thái `disabled`, `healthy`, `degraded` hoặc `unhealthy` theo các chức năng đang bật. Khi Kafka gián đoạn, ứng dụng có thể tiếp tục phục vụ chức năng độc lập theo chính sách đã chọn.

## Quyết định triển khai

### Trách nhiệm của từng thành phần

- Module toàn cục dùng [NestJS Kafka Transport](kafka-transport.md) cho cả gửi và nhận. Giữ nguyên cách khởi động gRPC. Khi Kafka được bật, chọn `PRODUCER`, `CONSUMER` hoặc mặc định `BOTH`. Mỗi service truyền `clientId` khi đăng ký module và khai báo `groupId` nếu bật nhận. Hai định danh này không lấy từ biến môi trường dùng chung.
- Producer bật idempotency, yêu cầu `acks: -1` và tắt tự tạo topic. Khi gửi thất bại, trả lỗi cho bên gọi. Xác nhận của broker chỉ cho biết tiến độ gửi thông điệp. Kết quả nghiệp vụ đến từ bên xử lý.
- Consumer dùng cơ chế giao ít nhất một lần và tắt tự động commit offset. Chỉ commit sau khi handler thành công hoặc broker xác nhận đã ghi DLT. Nếu ghi DLT thất bại, giữ offset, cảnh báo và không cho thông điệp sau vượt qua vị trí lỗi.
- Module nghiệp vụ đặt consumer riêng với controller gRPC. Cả hai gọi service nghiệp vụ. Service chịu trách nhiệm chống trùng bằng ID thông điệp và khóa nghiệp vụ, quyết định dùng Outbox và chuyển tín hiệu cho Saga. Thư viện Kafka độc lập với kho dữ liệu, Saga và Outbox.
- Mặc định Kafka là phụ thuộc tùy chọn. Khi mất kết nối, chức năng độc lập tiếp tục hoạt động. Cho phép cấu hình Kafka là phụ thuộc bắt buộc. Phân biệt lỗi cấu hình với sự cố kết nối tạm thời.

### Quyền và contract liên quan

- Dùng một topic cho mỗi loại và phiên bản theo mẫu `<domain>.<event|command>.<action>.v<version>`. Tên viết thường, không kèm thương hiệu hoặc môi trường. Trường bổ sung tương thích dùng lại phiên bản cũ. Thay đổi mất tương thích cần topic mới để hai phiên bản có thể cùng hoạt động.
- Mỗi thông điệp nghiệp vụ bắt buộc có key là ID đối tượng cần giữ thứ tự. Chỉ dựa vào thứ tự trong cùng partition của cùng topic. Sau khi chuyển DLT, việc replay có thể diễn ra sau các cập nhật mới hơn.
- Dùng JSON với các trường bắt buộc `messageId`, `type`, `version`, `source`, `timestamp`, `processId`, `payload`. Phiên bản phải khớp topic. Bên gọi HTTP hoặc gRPC truyền `processId` qua options. Handler Kafka tự truyền mã xử lý vào các lần gửi trong cùng handler nếu bên gọi không chỉ định mã khác. Thư viện sinh mã xử lý mới khi gửi ngoài handler mà không có mã từ bên gọi.
- Có thể dùng `correlationId` để nhóm các thông điệp thuộc một quy trình và `causationId` để chỉ thông điệp trực tiếp dẫn tới thông điệp hiện tại. Không dùng hai trường này thay cho khóa chống trùng.
- Ánh xạ từng topic sự kiện hoặc lệnh đến DTO tương ứng. Kiểm tra payload trước khi gửi, kiểm tra envelope và payload trước khi gọi handler. Chấp nhận trường bổ sung tương thích.
- Mỗi service mặc định dùng một group riêng. Nhiều group có thể nhận cùng sự kiện, nhiều instance cùng group chia nhau xử lý partition. Mỗi loại lệnh chỉ có một group nghiệp vụ chịu trách nhiệm. Trong một ứng dụng, mỗi cặp topic và group có tối đa một handler.
- Replay thủ công qua thư viện, có lịch sử và giới hạn theo group. Dùng topic replay riêng để tránh gửi lại cho các group đã xử lý thành công. Không thay đổi quyền trên các ứng dụng hiện tại.

## Kiểm chứng

Dùng một điểm kiểm thử tích hợp chính qua API công khai của `@common/kafka` trong ứng dụng NestJS thử nghiệm, theo cách bộ kiểm thử Saga khởi tạo module và quan sát kết quả qua giao diện mà service thật sử dụng. Chạy Kafka thật bằng Docker Compose. Tách topic và group của từng kịch bản khỏi dữ liệu ứng dụng.

Quan sát thông điệp handler nhận được, kết quả nghiệp vụ mô phỏng, vị trí đọc sau khi khởi động lại, bản ghi DLT, lịch sử replay, trạng thái kết nối và log. Không ràng buộc test vào thứ tự gọi hàm nội bộ của KafkaJS. Kiểm tra riêng tại bước biên dịch rằng kiểu payload sai bị từ chối.

Ví dụ trong README và kiểm thử dùng Booking gửi lệnh thu tiền cho Payment. Payment phát kết quả cho Booking và Notification. Cho một nhóm thất bại rồi phát lại riêng cho nhóm đó. Trong biến thể kết hợp Saga, dùng API công khai của Saga để bắt đầu, chuyển tín hiệu và đọc tiến độ. Mô phỏng bên giữ chỗ và thu tiền để đếm được số lần nghiệp vụ thực sự xảy ra.

## Tiêu chí nghiệm thu

- [x] Khởi tạo môi trường local và chạy lại Kafka Init không làm mất dữ liệu hoặc thay đổi topic đã có.
- [x] Cả hai cách đăng ký module cho phép inject service từ module nghiệp vụ. Chế độ chỉ gửi không cần group. Chế độ chỉ nhận không yêu cầu ứng dụng đăng ký producer nghiệp vụ.
- [x] Payload sai kiểu bị từ chối khi biên dịch. Dữ liệu sai khi chạy bị chặn trước khi gửi hoặc trước khi handler nhận. Phiên bản lệch topic không vào nghiệp vụ, trường bổ sung tương thích vẫn được chấp nhận.
- [x] Handler đăng ký bằng decorator nhận đúng lệnh hoặc sự kiện, key và metadata. Các group sự kiện nhận độc lập, các instance cùng group chia partition và giữ thứ tự theo key trong từng partition.
- [x] Với lỗi tạm thời kéo dài và cấu hình mặc định, handler được gọi tổng cộng 4 lần trước khi áp dụng chính sách lỗi. Dữ liệu không hợp lệ không kích hoạt retry nghiệp vụ.
- [x] Khi ghi DLT thất bại, khởi động lại vẫn đọc được thông điệp lỗi. Replay thành công chỉ đến group yêu cầu, giữ ID, key và mã xử lý, có lịch sử và không lặp lại tác vụ của group khác.
- [x] Nếu consumer dừng sau khi cập nhật nghiệp vụ nhưng trước khi commit, lần giao lại không tạo thêm giao dịch trong service mô phỏng.
- [x] Khi broker ngừng hoạt động, bên gửi nhận lỗi, health check phản ánh gián đoạn và chức năng độc lập vẫn chạy ở chế độ tùy chọn. Khi broker trở lại, consumer nhận tiếp. Log truy vết được theo mã xử lý và không lộ payload, token hay dữ liệu khách hàng.
- [x] Ví dụ thanh toán trong README và test thể hiện thành công, từ chối, Payment mất kết nối và Notification gặp lỗi độc lập.
- [x] Kiểm thử kết hợp Kafka thật với Saga qua API công khai. Saga giữ chỗ, gửi lệnh thanh toán và chờ tín hiệu. Thành công thì hoàn tất, bị từ chối thì nhả chỗ. Hai thư viện độc lập khi chạy ứng dụng.
- [x] Broker sai định dạng, thiếu group bắt buộc hoặc trùng handler chặn khởi động. Khi tắt Kafka, không có kết nối. Khi thiếu topic, ứng dụng không tự tạo topic. Khi xác thực sai, không thử lại vô hạn.
- [x] Kiểm tra `EARLIEST`, `LATEST` và trường hợp khởi động lại với offset đã commit. Hai instance cùng group có thể đăng ký cùng handler.
- [x] Với `PAUSE_PARTITION`, thông điệp kế tiếp cùng partition phải chờ, partition khác vẫn chạy. Với `DEAD_LETTER`, ghi DLT thành công mới được đi tiếp. Retry và replay giữ nguyên ID.
- [x] Từ chối hợp lệ không kích hoạt retry hay DLT. Khi kết quả chưa rõ hoặc tín hiệu đến muộn, không tự thu tiền lần nữa. Kiểm tra cả tín hiệu đến sớm, trùng và mâu thuẫn.
- [x] Khi hết thời hạn shutdown, handler có thể nhận tín hiệu hủy. Sau khi khởi động lại, thông điệp chưa hoàn tất được giao lại.

## Ngoài phạm vi

- Tích hợp Kafka vào các ứng dụng đang chạy, chuyển Audit hoặc Email Outbox sang Kafka, thay đổi luồng đặt tour hoặc thanh toán thật.
- Thay đổi Saga, Outbox, mô hình dữ liệu nghiệp vụ hoặc xây dựng thư viện Inbox dùng chung.
- Thực hiện request-response qua Kafka hoặc cam kết xử lý đúng một lần cho tác vụ bên ngoài Kafka.
- Triển khai cụm production, dựng cụm bảo mật riêng trên máy phát triển, tạo dashboard replay hay endpoint HTTP cho health check.

## Ghi chú

Áp dụng thuật ngữ **Sự kiện nghiệp vụ** và **Lệnh nghiệp vụ** trong bảng thuật ngữ dự án. ADR 0004 quy định trách nhiệm thử lại và chống trùng, ADR 0005 xác định service sở hữu Saga, ADR 0006 xác định ranh giới giao tiếp Kafka. Các topic và nghiệp vụ thanh toán trong ví dụ chỉ phục vụ kiểm thử và hướng dẫn sử dụng.
