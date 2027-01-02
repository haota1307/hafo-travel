# Backend

BFF sở hữu HTTP, validation và quyền endpoint. Service gRPC sở hữu nghiệp vụ và dữ liệu của mình. Các app trao đổi qua proto v1 trong `libs/interfaces`. Dùng alias của chính app cho source và test, `@common/...` cho thư viện dùng chung. [Alias](../server/tsconfig.base.json)

Đặt schema Mongoose (`*.schema.ts`) trong `server/libs/schemas/src/lib/` và import qua `@common/schemas/*`. Đặt entity TypeORM (`*.entity.ts`) trong `server/libs/entities/src/lib/` và import qua `@common/entities/*`. Module sở hữu dữ liệu đăng ký model và giữ repository trong app. Migration PostgreSQL nằm tại `server/apps/<app>/migrations/`.

## Ranh giới service

| App          | Phần sở hữu                                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BFF          | Endpoint HTTP, guards, Swagger và chuyển yêu cầu tới service                                                                                                   |
| Identity     | Hồ sơ, phiên, vai trò, cài đặt website và outbox cho thay đổi quản trị                                                                                         |
| Audit        | Nhận sự kiện từ outbox và cung cấp lịch sử quản trị. Identity ghi thay đổi và mục chờ trong cùng giao dịch, rồi gửi lại cùng event ID nếu cần                  |
| Media        | Chữ ký upload, xác nhận ảnh tại Cloudinary và hồ sơ media                                                                                                      |
| Notification | Nhận lệnh email qua Kafka, kiểm tra hiệu lực qua gRPC, gửi qua Resend và phát kết quả qua Kafka                                                                |
| Booking      | Lưu yêu cầu tư vấn, hành trình, bản nháp và bản đã đăng theo ngôn ngữ, lịch khởi hành, đơn đặt tour và lịch sử thay đổi trong PostgreSQL. Quản lý giữ chỗ.     |
| Payment      | Tạo yêu cầu thanh toán, nhận webhook, đồng bộ lịch sử chuyển khoản, đối soát và phát sự kiện qua outbox. [Hướng dẫn Payment](../server/apps/payment/README.md) |
| AI Agent     | Hội thoại, công cụ tra cứu, RAG và sở thích trên PostgreSQL với pgvector. Xem [luồng trợ lý](README.md#ai-agent-và-giỏ-hàng)                                   |

## Tổ chức module và chia sẻ code

Chỉ tạo thư mục khi module có phần việc tương ứng. Dùng `controllers/` cho điểm nhận request, `services/` cho nghiệp vụ và điều phối, `repositories/` cho truy vấn, `mappers/` cho chuyển đổi dữ liệu. Khi cần tách riêng, đặt quy tắc nghiệp vụ độc lập với database trong `domain/`, kiểm tra đầu vào đặc thù trong `validators/`, hằng số và kiểu dữ liệu trong `constants/` và `types/`. Giữ file đăng ký module ở gốc module.

- Giữ logic dùng trong một hàm ngay tại hàm đó. Dùng private method khi cần đặt tên cho một bước xử lý trong class. Tách service theo trách nhiệm có thể mô tả độc lập, tránh tạo lớp chỉ chuyển tiếp tham số.
- Nhiều class trong cùng module dùng chung logic thì giữ tại module. Nhiều module của cùng app dùng chung thì đặt trong thư mục `common/` theo alias của app. Ví dụ, `@booking/common/*` trỏ tới `apps/booking/src/app/modules/common/*`. Chỉ đưa logic vào `libs/` khi nhiều app dùng cùng một quy tắc và cùng ý nghĩa.
- Đặt tên hàm theo điều kiện nghiệp vụ phức tạp, chẳng hạn `canConfirmTaskCost`. Viết trực tiếp điều kiện đơn giản. Dùng guard và trả về sớm để giảm lồng nhau, giữ thứ tự kiểm tra quyền và trả lỗi.
- Đặt tên cho giá trị cố định có ý nghĩa nghiệp vụ. Trước khi bỏ import, kiểu, hàm, lớp trung gian hoặc bước mapping, kiểm tra cả đăng ký dependency injection, decorator, handler và các trường thực sự trả về.

## Cấu hình ứng dụng

- Đọc biến môi trường, đặt giá trị mặc định và kiểm tra giới hạn trong `apps/<app>/src/configuration/`. Đăng ký nhóm cấu hình trong `index.ts` bằng `@ValidateNested()` và `@Type()` để `createConfiguration()` kiểm tra khi khởi động. Xem [cấu hình AI Agent](../server/apps/ai-agent/src/configuration/index.ts).
- Service nhận cấu hình qua dependency injection. Tránh đọc lại `process.env` khi xử lý từng yêu cầu. Giữ cấu hình liên app trong `libs/configuration` khi cùng ý nghĩa và quy tắc.
- Phân biệt giá trị rỗng với số `0` hợp lệ. Ví dụ, `AI_AGENT_SYNC_SECONDS=0` tắt đối chiếu định kỳ, còn giá trị rỗng dùng mặc định 86400 giây. Sự kiện Kafka và thao tác đồng bộ thủ công vẫn hoạt động. Khi kiểm tra số nguyên, giữ giới hạn trên và thứ tự ưu tiên của giá trị truyền vào constructor.

## Kiểm tra đầu vào

DTO và `ValidationPipe` của BFF kiểm tra dữ liệu HTTP như kiểu, trường bắt buộc, định dạng và giới hạn cố định. Service kiểm tra quy tắc phụ thuộc nghiệp vụ hoặc trạng thái hiện tại, chẳng hạn đơn còn được gia hạn hay hạn giữ chỗ mới có muộn hơn hạn cũ.

Trước khi bỏ kiểm tra lặp, lần theo từng bên gọi và so sánh dữ liệu được chấp nhận, mã lỗi và nội dung phản hồi. RPC gọi trực tiếp không đi qua pipe HTTP. Nếu một đường gọi chưa kiểm tra đủ, giữ kiểm tra cần thiết tại đầu vào gRPC hoặc nơi đang bảo đảm quy tắc đó. Chỉ tách validator dùng chung khi các đường gọi có cùng yêu cầu.

Ví dụ, khi tạo đơn có thể bỏ trống hạn giữ chỗ, còn khi gia hạn thì bắt buộc nhập. Cả hai luồng đều phải từ chối thời điểm thiếu múi giờ. Xem [DTO tạo đơn và gia hạn](../server/libs/interfaces/src/lib/gateway/booking/reservation-request.dto.ts) và [xử lý giữ chỗ](../server/apps/booking/src/app/modules/reservation/services/booking-hold.service.ts).

## Kiểm tra và xử lý chuỗi

1. Ưu tiên API có sẵn của JavaScript hoặc Node.js như `startsWith()`, `endsWith()` và `URL.parse()`.
2. Dùng thư viện đã có nếu đáp ứng đúng yêu cầu. Ví dụ, dùng `isUUID(value, '4')` của `class-validator` để kiểm tra UUID v4.
3. Cân nhắc thêm thư viện chuyên dụng khi có nhiều nhu cầu liên quan mà các API và thư viện hiện có chưa đáp ứng.
4. Chỉ dùng regex khi các cách trên không phù hợp. Đặt regex phức tạp trong hàm có tên mô tả rõ mục đích.

Khi thay regex, đối chiếu cả dữ liệu được chấp nhận và bị từ chối. Ví dụ, nếu giờ tập trung bắt buộc có dạng `HH:mm`, chỉ dùng `isMilitaryTime()` sẽ chấp nhận cả `0805` bên cạnh `08:05`.

## Truy vấn và giao dịch

Repository có thể dùng SQL trực tiếp. Với truy vấn dài, tách danh sách cột và các mệnh đề `FROM`, `JOIN`, `WHERE`, `ORDER BY` thành các dòng dễ đối chiếu. Giữ tham số tách khỏi chuỗi SQL. Chỉ tách biểu thức dùng chung khi các truy vấn thực sự lặp cùng logic.

Khi chuyển truy vấn giữa service và repository, giữ nguyên phạm vi transaction, thứ tự đọc ghi, loại khóa và thời điểm lấy khóa. Ví dụ, chọn công việc cần nhắc, cập nhật mốc nhắc và ghi thông báo vào hàng đợi phải dùng cùng một transaction.

## Phân quyền dashboard

- Giữ mã quyền trong [PERMISSION](../server/libs/constants/src/lib/enum/role.enum.ts). Khai báo nhóm menu, quyền đọc, quyền chi tiết và các thao tác của từng trang trong [dashboard-permissions.ts](../server/libs/constants/src/lib/dashboard-permissions.ts). Giữ module này độc lập để sinh mã cho client.
- Identity và client dùng chung quy tắc cấp và thu hồi. Cấp thao tác của trang kèm quyền Xem. Khi bỏ Xem, gỡ thao tác phụ thuộc và giữ quyền đọc nếu trang khác còn dùng. Quyền dùng chéo như tải ảnh và gán vai trò không tự mở thêm trang. BFF vẫn kiểm tra quyền trên từng endpoint.
- Sau khi cài dependency của client và server, chạy `npm run generate:permissions` trong `server/` để đồng bộ client và quyền quản trị viên trong seed. Lệnh này chỉ cập nhật các file trong repo. Chạy `npm run check:permissions` trong cùng thư mục để đối chiếu danh mục, kiểm thử frontend và kiểm thử HTTP qua BFF.

## Theo một request

```text
HTTP DTO → BFF controller → gRPC v1 → controller của service → service → repository
```

| Khi sửa            | Trách nhiệm                                                                                                 | Source mẫu                                                                                                                                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Endpoint HTTP      | Kiểm tra DTO, khai báo quyền, gọi typed client qua `requestGrpc` và chọn dữ liệu để interceptor bọc một lần | [RoleController của BFF](../server/apps/bff/src/app/modules/role/controllers/role.controller.ts) · [HTTP DTO](../server/libs/interfaces/src/lib/gateway/role/role-request.dto.ts)      |
| Contract gRPC      | Sửa proto, chạy `npm run proto:generate` từ `server/` và cập nhật cả bên gọi lẫn bên nhận                   | [identity.proto](../server/libs/interfaces/src/lib/proto/identity/v1/identity.proto)                                                                                                   |
| Nhận RPC           | Dùng type và tên method sinh từ proto, gọi service rồi map kết quả về response                              | [RoleController của Identity](../server/apps/identity/src/app/modules/role/controllers/role.controller.ts)                                                                             |
| Nghiệp vụ          | Kiểm tra điều kiện, điều phối dependency và quyết định thứ tự ghi dữ liệu, cập nhật cache, phát sự kiện     | [RoleService](../server/apps/identity/src/app/modules/role/services/role.service.ts)                                                                                                   |
| Lưu và trả dữ liệu | Repository giữ query database. Mapper chọn rõ trường trả ra, chuyển kiểu ID và thời gian                    | [RoleRepository](../server/apps/identity/src/app/modules/role/repositories/role.repository.ts) · [Mapper](../server/apps/identity/src/app/modules/role/mappers/role-profile.mapper.ts) |
| Đăng ký dependency | Khai báo provider, model và export service ở module sở hữu                                                  | [RoleModule](../server/apps/identity/src/app/modules/role/role.module.ts)                                                                                                              |

Khi một RPC gọi tiếp service khác, truyền process ID và deadline còn lại qua helper chung. Process ID dùng để nối log giữa các chặng. Các cổng gRPC nội bộ chỉ dành cho service tin cậy. [RPC helper](../server/libs/utils/src/lib/rpc.util.ts)

Với lệnh bất đồng bộ và sự kiện, dùng [KafkaModule](../server/libs/kafka/README.md) theo [ADR 0010](adr/0010-nestjs-kafka-transport.md). Khai báo typed topic và đăng ký controller có `@KafkaEvent()` hoặc `@KafkaCommand()` ở module sở hữu. `Transport.GRPC` phục vụ RPC và `Transport.KAFKA` xử lý thông điệp một chiều với vòng đời riêng. Chỉ áp dụng `GrpcLoggingInterceptor` cho gRPC. Nghiệp vụ giữ khóa chống trùng khi Kafka giao lại thông điệp.

Trước khi đổi contract, lần theo cả HTTP DTO, proto, mapper và nơi tiêu thụ response. Test của app nằm ở `apps/<app>/tests/`, test thư viện ở `libs/<lib>/tests/`. Chạy lint/test của phần bị ảnh hưởng và build các app dùng contract khi contract thay đổi. [Lệnh kiểm tra](../server/README.md#kiểm-tra)

## Kiểm tra khi refactor

- Giữ nguyên hành vi, quyền, API, proto và schema dữ liệu. Ghi riêng lỗi hoặc vấn đề kiến trúc phát hiện ngoài phạm vi để xem xét.
- Luôn dùng `{}` cho thân `if`, `else` và vòng lặp. Dùng [ESLint](../server/eslint.config.mjs) để kiểm tra dấu ngoặc, import và biến không dùng, ranh giới module và điều kiện thừa mà TypeScript xác định được. Tránh giới hạn cứng số dòng, số tham số hoặc cấm regex.
- Ưu tiên test qua điểm gọi hiện có. Bổ sung ca hồi quy cho logic phức tạp dễ đổi hành vi, gồm cả trường hợp bị từ chối. Chạy formatter, lint, test liên quan và build các app bị ảnh hưởng. Rà diff và nêu rõ kiểm tra nào bị bỏ qua hoặc chưa chạy được.
