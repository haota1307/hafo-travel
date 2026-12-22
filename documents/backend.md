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
| Notification | Gửi email qua Resend theo yêu cầu gRPC                                                                                                                         |
| Booking      | Lưu yêu cầu tư vấn, hành trình, bản nháp và bản đã đăng theo ngôn ngữ, lịch khởi hành, đơn đặt tour và lịch sử thay đổi trong PostgreSQL. Quản lý giữ chỗ.     |
| Payment      | Tạo yêu cầu thanh toán, nhận webhook, đồng bộ lịch sử chuyển khoản, đối soát và phát sự kiện qua outbox. [Hướng dẫn Payment](../server/apps/payment/README.md) |
| AI Agent     | Khung module cho hội thoại. Xem luồng dự kiến trong [tổng quan](README.md)                                                                                     |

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
