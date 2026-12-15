# Dùng Kafka cho sự kiện và lệnh bất đồng bộ

Các service dùng gRPC khi bên gọi cần kết quả ngay và Kafka khi gửi sự kiện hoặc lệnh bất đồng bộ. Một sự kiện có thể có nhiều bên quan tâm, còn mỗi lệnh có một bên chịu trách nhiệm thực hiện. Cách phân chia này giúp dự án giữ một cơ chế gọi đồng bộ duy nhất.

Service nghiệp vụ quyết định khi nào cần kết hợp Kafka với Outbox để lưu bền vững thông điệp cần gửi hoặc với [Saga](0005-saga-orchestration.md) để điều phối quy trình. Thư viện Kafka chỉ phụ trách truyền nhận thông điệp, độc lập với hai cơ chế này và cơ sở dữ liệu nghiệp vụ.

## Tích hợp với NestJS

Dự án chọn đóng gói KafkaJS trực tiếp trong `@common/kafka` để quản lý vòng đời kết nối và tiến độ đọc thông điệp mà vẫn giữ cách khởi động gRPC hiện tại. Đổi lại, thư viện phải tự tìm và đăng ký các consumer qua `DiscoveryService`, đồng thời chờ các tác vụ đang xử lý khi ứng dụng dừng.

Mỗi ứng dụng đăng ký `KafkaModule` toàn cục qua `forRoot()` hoặc `forRootAsync()`. Mặc định ứng dụng vừa gửi vừa nhận, có thể chọn chỉ gửi hoặc chỉ nhận. Chỉ ứng dụng bật nhận thông điệp mới cần `groupId`.

Thư viện kiểm tra kiểu dữ liệu theo topic khi gọi `KafkaService.publish()` và `sendCommand()`. Mỗi module nghiệp vụ đặt các handler `@KafkaEvent()` và `@KafkaCommand()` trong thư mục `consumers/` và gọi cùng service nghiệp vụ với controller gRPC.

## Hợp đồng thông điệp

Mỗi loại sự kiện hoặc lệnh có topic riêng theo mẫu `<domain>.<event|command>.<action>.v<version>`, viết thường, không kèm thương hiệu hay môi trường. Cách này giúp bên nhận chỉ đăng ký loại mình cần. Bên gửi phải dùng ID của đối tượng nghiệp vụ làm partition key. Thứ tự chỉ được bảo đảm trong một partition của một topic.

Thông điệp JSON gồm `messageId`, `type`, `version`, `source`, `timestamp`, `processId` và `payload`. Thư viện giữ `processId` xuyên suốt HTTP, gRPC và Kafka, chỉ tạo mới khi bắt đầu luồng. Bên gửi có thể cung cấp định danh sẵn có, thêm `correlationId` để liên kết quy trình và `causationId` để chỉ thông điệp trực tiếp dẫn tới thông điệp hiện tại.

Hai đầu dùng chung lớp DTO và `class-validator` để kiểm tra dữ liệu khi chạy. Bên nhận chấp nhận trường bổ sung tương thích. Thay đổi gây mất tương thích cần topic phiên bản mới để hai phiên bản cùng hoạt động trong thời gian chuyển đổi. Phiên bản trong thông điệp phải khớp với topic.

Mỗi service mặc định có một consumer group riêng và có thể tách thêm group khi cần xử lý độc lập. Mỗi loại lệnh chỉ có một group chịu trách nhiệm. Handler nhận payload và có thể đọc metadata qua tham số thứ hai `KafkaMessageContext`. Thư viện quản lý việc ghi nhận tiến độ đọc (commit offset).

## Giao nhận và phục hồi

Dự án chọn giao nhận ít nhất một lần (at-least-once). Producer bật chế độ idempotent, yêu cầu `acks: -1` và tắt tự tạo topic. Nếu consumer dừng sau khi ghi dữ liệu nhưng trước khi commit offset, hệ thống có thể giao lại thông điệp. Service nghiệp vụ chịu trách nhiệm chống trùng bằng `messageId` và khóa nghiệp vụ phù hợp.

Thư viện chỉ thử lại lỗi tạm thời khi thao tác an toàn, theo khoảng chờ tăng dần có thêm độ lệch ngẫu nhiên. Trong lúc thử lại, consumer giữ thứ tự trên partition gặp lỗi và tiếp tục xử lý các partition khác. Service quyết định cách xử lý từ chối nghiệp vụ và đối soát kết quả chưa rõ trước khi lặp lại thao tác có tác dụng phụ.

Thư viện chỉ commit offset sau khi handler thành công hoặc sau khi broker xác nhận đã lưu thông điệp lỗi vào Dead Letter Topic (DLT) riêng của nhóm nhận. Nếu ghi DLT thất bại, thư viện giữ nguyên offset và cảnh báo. Mọi lần gửi lại cùng thông điệp đều giữ `messageId`, kể cả khi gửi từ Outbox. Khi phát lại thủ công, thư viện còn giữ `processId` và key, ghi lịch sử và chỉ chuyển tới nhóm cần xử lý.

Mặc định `DEAD_LETTER` cho phép xử lý tiếp sau khi chuyển thông điệp lỗi sang DLT. Khi phát lại, thông điệp cũ có thể đến sau thông điệp mới. Handler cần thứ tự nghiêm ngặt chọn `PAUSE_PARTITION` để giữ offset và dừng riêng partition gặp lỗi đến khi sự cố được xử lý.

Mỗi ứng dụng chỉ đăng ký một handler cho mỗi cặp topic và consumer group. Nếu hai tác vụ cần thử lại độc lập, chúng dùng hai group riêng để lỗi ở một tác vụ không khiến tác vụ đã thành công phải chạy lại.

Mặc định ứng dụng vẫn phục vụ các chức năng độc lập khi Kafka mất kết nối. Thư viện báo lỗi gửi cho bên gọi, phản ánh tình trạng kết nối qua health check và tự kết nối lại. Service có thể cấu hình Kafka là phụ thuộc bắt buộc.
