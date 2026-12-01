# Backend starter

Bộ khung Nx + NestJS microservices để phát triển nghiệp vụ mới.

Hướng dẫn cho AI và quy ước phát triển: [instructions](instructions/README.md). Test nằm trong `apps/<app>/tests/` hoặc `libs/<lib>/tests/`, tách khỏi source runtime.

## Thành phần giữ lại

- `apps/bff`: HTTP gateway, Swagger, validation, logging và guards.
- `apps/identity`: tạo/tra cứu người dùng, gán role và CRUD role, lưu MongoDB.
- Ba app gRPC `booking`, `payment` và `ai-agent` đã có khung module nghiệp vụ. [Sơ đồ và trách nhiệm từng module](instructions/services.md).
- `apps/notification`: app gRPC gửi email qua Resend.
- `apps/audit`: app gRPC ghi và tra cứu lịch sử quản trị trong MongoDB.
- `apps/media`: app gRPC cấp chữ ký upload ảnh lên Cloudinary, xác nhận ảnh và tra cứu hồ sơ trong MongoDB.
- `libs`: cấu hình, constants, decorators, entities, guards, interceptors, interfaces, middlewares, schemas và utils.
- BaseEntity + TypeORM/PostgreSQL cho module mới; BaseSchema + MongoDB cho dữ liệu hiện tại.
- Redis, Docker providers, seed vai trò, ESLint, Prettier và Jest.

Đã bỏ nghiệp vụ hóa đơn/sản phẩm, API và các hợp đồng dữ liệu tương ứng, quyền kế toán, e2e hóa đơn và liên kết Nx Cloud cũ.

## Cấu hình và chạy

Dùng Node.js 26.13.0 LTS và npm đi kèm theo `.nvmrc` ở root. Với nvm-windows, chạy `nvm use 26.13.0`. `engines` giới hạn Node 26.

Dependency được ghim stable trong `package.json` và `package-lock.json`: Nx 24.0.6, NestJS 12.4.2, TypeORM 1.1.2, Mongoose 9.12.1 và ESLint 10.14.0. Compiler TypeScript 7.0.2 cài qua `@typescript/native`; alias `typescript` trỏ tới `@typescript/typescript6@6.0.2` cho programmatic API của Nx, ts-loader, ts-jest và editor theo [hướng dẫn Nx](https://nx.dev/docs/kb/typescript-7). Khi nâng tiếp, chạy migration và kiểm tra tương thích cả toolchain.

Cấu hình ngoại lệ dependency trong `overrides` của `package.json` ghim `@nx/nest > @nestjs/schematics` ở `12.0.13` và khai báo các ngoại lệ peer cho `@nest-lab/throttler-storage-redis`, `@nestjs/typeorm`, `typeorm`, `@nx/nest` và `@nx/webpack` vì metadata còn khai báo major cũ. Giữ phiên bản ghim trong `package.json` và kiểm chứng build/test/generator khi nâng cấp. Công cụ seed dùng MongoDB driver từ `mongoose.mongo`.

1. Chạy `npm ci`.
2. Tạo `.env` từ `.env.example`, điền thông tin kết nối và [hai khóa riêng cho access JWT và refresh JWT](instructions/rbac.md#khóa-ký-jwt). Dùng database riêng để giữ dữ liệu độc lập; chỉ đưa `.env.example` vào Git.
3. Chạy `docker compose -f docker-compose.provider.yaml up -d --wait` để bật MongoDB 9.0.4, Redis 8.10.3, PostgreSQL 18.6 và pgAdmin 9.19.0. MongoDB local khởi tạo replica set `rs0` có xác thực. Dữ liệu nằm trong `docker/docker_data`, với các thư mục `mongodb-9`, `redis-8`, `postgresql-18` và `pgadmin-9`. Các cổng mặc định cần còn trống.
4. Chạy `npm run dev-lite` để bật BFF, Identity, Notification, Audit và Media.

Từ thư mục `server`, dùng `npx nx serve booking` để chạy riêng Booking hoặc `npm run dev` để chạy cả tám app. Booking, Payment và AI Agent chỉ cần Node và các dependency đã cài. BFF và Identity dùng Redis/MongoDB theo cấu hình bên trên. Audit và Media cần MongoDB.

Các app dùng chung `server/.env`. Identity, AI Agent, Audit và Media chọn database riêng qua `<APP>_MONGODB_DB_NAME`. Từ thư mục `server`, có thể chạy bundle đã build bằng `node dist/apps/booking/main.js`. [Cấu hình theo service](instructions/services.md#cấu-hình-và-seed).

`RedisProvider` tạo và đóng client `ioredis` cho cache phân quyền và giới hạn request. BFF dùng hai client theo tùy chọn kết nối của mỗi luồng. Identity có client cache trong tiến trình riêng. Cả hai app dùng cùng Redis server với host và port từ `REDIS_CONFIG`. [Cấu hình Redis](libs/configuration/src/lib/redis.config.ts)

Để gửi email, điền `RESEND_API_KEY` có quyền gửi và `RESEND_FROM_EMAIL` là địa chỉ gửi trên domain đã xác minh với Resend vào `server/.env`. Chạy riêng app bằng `npx nx serve notification`. App lắng nghe gRPC ở cổng `5105`. Khi chưa cấu hình Resend, app vẫn khởi động và trả `UNAVAILABLE` cho yêu cầu gửi.

Đăng ký và khôi phục tài khoản dùng `AUTH_PUBLIC_ORIGIN` để tạo liên kết về client. Chạy `node tools/auth-storage.cjs migrate` để chuẩn bị index và role `client`. Đăng nhập Google dùng `GOOGLE_CLIENT_ID` cùng giá trị với `NEXT_PUBLIC_GOOGLE_CLIENT_ID` của client. Xem [luồng tự đăng ký và khôi phục](instructions/rbac.md#tự-đăng-ký-và-khôi-phục-tài-khoản).

Quản lý khách hàng dùng `customer.create` để mời hoặc gửi lại lời mời và `customer.update` để sửa thông tin (họ tên, ngày sinh, số điện thoại, địa chỉ) hoặc khóa/mở khóa. Danh sách dùng `GET /api/user/customers` với quyền `customer.get_all`. BFF và Identity cần cùng phiên bản contract. [Controller khách hàng của Identity](apps/identity/src/app/modules/user/controllers/customer.controller.ts) · [Tìm kiếm, phân trang và quyền truy cập](instructions/rbac.md#tài-khoản-khách-hàng)

Trang quản lý tài khoản nội bộ dùng `/api/user/internal`. Lời mời dùng cùng `AUTH_PUBLIC_ORIGIN` và cấu hình gửi thư của Notification. Chạy BFF, Identity và Notification khi kiểm tra gửi lời mời. Triển khai BFF và Identity cùng phiên bản trước khi sử dụng thao tác khóa. [Quyền và contract tài khoản nội bộ](instructions/rbac.md#tài-khoản-nội-bộ).

RPC nội bộ `notification.v1.NotificationService/SendEmail` nhận `to`, `subject`, ít nhất một trong hai trường `text` hoặc `html`, và `idempotencyKey`. Dùng một khóa riêng cho mỗi email và giữ cùng khóa cùng nội dung khi thử lại. `emailId` là mã Resend trả về khi tiếp nhận thư. [Contract gRPC](libs/interfaces/src/lib/proto/notification/v1/notification.proto) · [API gửi email của Resend](https://resend.com/docs/api-reference/emails/send-email) · [Quy tắc chống gửi trùng](https://resend.com/docs/dashboard/emails/idempotency-keys).

Trang **Nhật ký quản trị** đọc `GET /api/audit/events` để lọc, sắp xếp và phân trang. [Tham số truy vấn](instructions/services.md#ghi-và-tra-cứu-lịch-sử-quản-trị)

Người xem cần quyền `UI:dashboard/audit-logs` trên trang và `audit.get_all` ở API. Seed mới cấp cả hai quyền cho `administrator`. Với dữ liệu đã có, chạy `node tools/audit-access.cjs migrate` từ `server` với MongoDB và Redis của môi trường đích. Lệnh chỉ bổ sung hai quyền vào vai trò `administrator` và xóa cache quyền của vai trò này. [Phân quyền nhật ký](instructions/rbac.md#cơ-chế-kiểm-tra)

Nếu đang dùng MongoDB standalone từ Compose cũ, sao lưu dữ liệu trước khi khởi động Compose mới. Compose dùng lại mount `mongodb-9` và khởi tạo replica set sau khi xác thực. Thêm `replicaSet=rs0&directConnection=true` vào `MONGODB_URL` local theo `.env.example`, giữ tên database và thông tin xác thực đã dùng. Nếu volume đang dùng tài khoản quản trị MongoDB riêng, điền tên và mật khẩu đó vào `MONGO_INITDB_ROOT_USERNAME` và `MONGO_INITDB_ROOT_PASSWORD` để Compose kiểm tra trạng thái replica set. Với môi trường triển khai, chuẩn bị replica set theo cấu hình của môi trường, triển khai Audit trước rồi cập nhật BFF và Identity cùng đợt. [Chuyển MongoDB standalone sang replica set](https://www.mongodb.com/docs/manual/tutorial/convert-standalone-to-replica-set/)

Chạy riêng Audit bằng `npx nx serve audit`. App lắng nghe gRPC ở cổng `5107` và ghi vào collection `audit_events` trong database `audit` theo mặc định. Identity lưu mục chờ gửi trong `audit_outbox` và tự gửi lại nếu Audit tạm dừng. Có thể theo dõi mục còn chờ qua `nextAttemptAt` và `attempts`, mục bị Audit từ chối qua `failedAt` và mã sự kiện trong server log. Chỉ mở gRPC Audit cho service nội bộ tin cậy. [Luồng nhật ký](instructions/services.md#ghi-và-tra-cứu-lịch-sử-quản-trị)

Media mặc định lắng nghe gRPC nội bộ ở cổng `5108` và dùng database `media`. Media hỗ trợ JPEG, PNG, WebP, SVG và ICO. Cài đặt website cho phép dùng ICO ở trường favicon. Để bật upload, điền `MEDIA_CLOUDINARY_CLOUD_NAME`, `MEDIA_CLOUDINARY_API_KEY` và `MEDIA_CLOUDINARY_API_SECRET` trong `server/.env`. Khi thiếu credential, thao tác cần Cloudinary trả `503`. Có thể chạy riêng app bằng `npx nx serve media`. [Luồng upload ảnh](instructions/services.md#upload-ảnh-dùng-chung)

Seed mới cấp `media.upload` và `media.get_by_id` cho `administrator`. Với DB Identity đang dùng, chạy `node tools/media-access.cjs migrate` từ `server` để bổ sung hai quyền vào role đó và xóa cache phân quyền của role trong Redis. Với role tùy chỉnh, cấp quyền qua API cập nhật role. [Quyền Media](instructions/rbac.md#cơ-chế-kiểm-tra)

Trang **Cài đặt website** lưu nhận diện, liên hệ và SEO trong collection `site_settings` của Identity. `npm run dev-lite` đã chạy các app cần thiết. Seed mới cấp quyền xem và sửa cho `administrator`. Với DB Identity đang dùng, chạy `node tools/site-settings-access.cjs migrate` từ `server` để cấp `UI:dashboard/site-settings`, `site-settings.update` và `media.upload` cho `administrator` rồi làm mới cache quyền. Với vai trò tùy chỉnh, cấp **Xem** và **Sửa** ở hàng **Cài đặt website** theo nhu cầu. [Contract cài đặt website](instructions/services.md#cài-đặt-website)

Đăng nhập Google tự liên kết theo email với tài khoản tự đăng ký đã xác minh. Quản trị viên bootstrap có thể đăng nhập bằng đúng Gmail đã dùng khi khởi tạo. Khi email mới, Identity tạo tài khoản với role `client`. Lần đăng nhập sau tìm lại hồ sơ theo Google subject.

Khi nâng cấp môi trường đang có dữ liệu Identity, đổi tên biến `MONGODB_DB_NAME` thành `IDENTITY_MONGODB_DB_NAME` và giữ giá trị hiện tại. Nếu môi trường cũ dùng mặc định, đặt `IDENTITY_MONGODB_DB_NAME=backend_app` để tiếp tục đọc dữ liệu cũ. Môi trường mới mặc định dùng `identity`.

Swagger theo cấu hình mẫu: http://localhost:3300/api/docs.

Compose mặc định bật bốn dịch vụ, không cần profile. MongoDB dùng cổng 27017, Redis 6379, PostgreSQL 5432, và pgAdmin http://localhost:5050.

PostgreSQL 18 mount volume tại `/var/lib/postgresql`. Các thư mục dữ liệu cũ như `postgres_data` (PostgreSQL 17) được giữ nguyên trong `docker/docker_data`. Nếu cần dữ liệu cũ, thực hiện backup và migration riêng trước khi đổi volume; seed role chỉ chạy lên database mới được chọn rõ. Khi chuyển thư mục dữ liệu đang dùng, dừng container trước khi di chuyển và giữ đúng phiên bản database.

## Phát triển nghiệp vụ mới

Thêm module/service theo cấu trúc controller → service → repository. Contract ở `libs/interfaces/src/lib/proto/<service>/v1`; chạy `npm run proto:generate` và commit type sinh trong `libs/interfaces/src/lib/grpc`. Buf/ts-proto giữ contract, bỏ helper decorator/comment không dùng, sinh hằng số tên RPC `<SERVICE>_METHODS` từ proto và chạy formatter.

Identity dùng `NestFactory.createMicroservice`, chỉ mở gRPC. BFF giữ HTTP/Swagger, lấy typed client qua `GrpcProvider` và `ClientGrpc.getService` trong `onModuleInit`. Controller dùng `@GrpcMethod(SERVICE_NAME, SERVICE_METHODS.METHOD_NAME)`, package/service/method khớp proto; config lấy đường dẫn từ `protobufFileName` được sinh cùng contract.

Các app dùng `createConfiguration(Configuration)` để khởi tạo và kiểm tra cấu hình. Các app gRPC khai báo `GRPC_SERV` và `APP_CONFIG` theo mẫu Identity. Mỗi app chọn địa chỉ lắng nghe bằng `grpcServerOptions` tại `src/main.ts`. Các bundle copy cây proto vào `dist/apps/<app>/proto`, giữ đường dẫn import. HTTP DTO thuộc `gateway`; schema MongoDB được map rõ sang UserProfile/RoleProfile trước khi trả gRPC.

BFF dùng `requestGrpc` lấy raw protobuf response; `HttpResponseInterceptor` bọc một lần thành `ResponseDto`. Create-user lấy `response.message` để giữ data dạng chuỗi. Service nội bộ dùng `requestGrpcData` trả Promise. Metadata `x-process-id` giữ correlation ID; `grpcCallContext(metadata, call)` truyền deadline còn lại qua các chặng.

RPC mặc định tối đa 10 giây, không vượt deadline nhận vào và không tự retry. Hủy RPC đang chờ không bảo đảm rollback/dừng side effect đã chạy. `GrpcLoggingInterceptor` giữ thông báo lỗi nghiệp vụ 4xx và dùng `INTERNAL_SERVER_ERROR` cho chi tiết lỗi nội bộ. BFF đọc status và message từ trailer `rpc-error-bin`, kể cả mảng validation Unicode. Status gRPC chuẩn được map sang HTTP, gồm UNAUTHENTICATED → 401, UNAVAILABLE → 503, DEADLINE_EXCEEDED → 504. Log chỉ metadata, method, status và thời gian.

BFF cung cấp `POST /api/auth/login`, `/api/auth/refresh`, `/api/auth/logout` và tự xác minh access JWT bằng secret dùng chung trước khi chạy API bảo vệ. BFF và Identity dùng chung Redis để cache role hiện tại theo user và permissions theo role. Sửa role hoặc gán lại role qua Identity có hiệu lực từ request kế tiếp. Redis cũng giới hạn tần suất request. Trước khi sử dụng, chạy migration, seed role trên DB mới và cấp credential theo [hướng dẫn vận hành Authentication](instructions/rbac.md#cấp-thông-tin-đăng-nhập).

TypeORM đã bỏ entity sản phẩm và dùng autoLoadEntities. Đăng ký entity mới qua TypeOrmModule.forFeature và bổ sung TYPEORM_CONFIG/TypeOrmProviders ở service sử dụng. synchronize mặc định tắt; quản lý schema bằng migration của dự án mới.

RBAC theo user → đúng một role → nhiều permission, kiểm tra bằng `PermissionGuard` và decorator `Permissions`. Tạo user cần đồng thời `user.create` và `user.assign_roles`. Đổi role cần `user.assign_roles`. Trường `roles` là mảng đúng một phần tử. Trang Vai trò quản lý role tùy chỉnh và dùng `UI:dashboard/roles`. Trang Phân quyền dùng `UI:dashboard/permissions` cùng quyền API đọc và cập nhật role. Role tùy chỉnh có mã duy nhất và hỗ trợ tên tiếng Việt, tiếng Anh. API đọc role trả số tài khoản được gán. API từ chối xóa khi role đang được sử dụng và từ chối sửa hoặc xóa hai role hệ thống `administrator` và `client`. gRPC nằm trong mạng riêng cho service tin cậy. Xem [contract và quyền truy cập](instructions/rbac.md).

Identity xử lý lần lượt các thao tác ghi liên quan đến cùng một role trong một tiến trình. Triển khai hiện tại dùng một tiến trình Identity nhận các thao tác ghi role và gán role.

## Kiểm tra

App và library dùng TypeScript strict chung. ESLint kiểm tra dấu ngoặc và khoảng cách giữa các bước. Source và test của app dùng alias riêng, ví dụ `@identity/user/services/user.service`. Thư viện dùng chung dùng `@common/...`. Các alias nằm trong [tsconfig.base.json](tsconfig.base.json). Xem [quy ước triển khai](instructions/coding.md) để biết thứ tự import và cách thêm alias cho app mới.

- `npm run build` build cả tám app.
- `npm run typecheck`: dùng compiler TypeScript 7 để kiểm tra toàn bộ app/library/spec.
- `npm run lint`: kiểm tra lint workspace.
- `npm test` chạy các suite BFF, Identity, Audit, Media, configuration và interceptors. Suite BFF dùng HTTP và gRPC trên localhost với dependency được mock.
- `npx nx run-many -t test`: chạy các test được bổ sung cho dự án mới.

Nâng cấp toolchain đã chạy migration Nx; không chạy seed/migration database, không khởi động container và không xóa dữ liệu hiện có.

Source ứng dụng giữ CommonJS, dùng `module`/`moduleResolution: nodenext` và target ES2023; Node 26 hỗ trợ require ESM của Nest 12. Các target Webpack CLI 7 dùng `--mode` và `NODE_ENV` rõ ràng cho production/development. Jest 30 bật VM Modules qua target default trong `nx.json`; spec dùng `isolatedModules: true` cho ts-jest, kiểm tra kiểu đầy đủ bằng `npm run typecheck`.

## Tích hợp frontend

Next đọc `data.permissions` từ `GET /api/user/me` để kiểm tra từng trang độc lập. `data.user` chứa hồ sơ cơ bản và vai trò hiện tại dưới dạng `roles: [{ id, name }]`. Ví dụ, `UI:dashboard` mở trang tổng quan, `UI:dashboard/users` mở trang Người dùng. Với database đang sử dụng, cấp các mã tương ứng cho role tùy chỉnh qua API theo [hướng dẫn RBAC](instructions/rbac.md#cơ-chế-kiểm-tra).

Client ở [../client](../client/README.md), cấu hình mẫu `API_URL=http://localhost:3300/api` theo `PORT=3300`, `GLOBAL_PREFIX=api` của `.env.example`. Nếu đổi cấu hình backend, cập nhật URL phía client tương ứng.

BFF có `GET /api/user/me`, tạo user, thay role user, CRUD role và tra cứu nhật ký theo [bảng API RBAC](instructions/rbac.md). Response HTTP thành công là `{ statusCode, message, data, code, processId, duration }`, giữ `code: Success`. Frontend gửi `page` để đọc `events`, `total` và `actionCounts` cho nhật ký. Validation 400 trả mảng chuỗi. Next lấy access token từ cookie HttpOnly cho request BFF.

Danh sách vai trò và tài khoản nội bộ nhận `sortBy`, `sortOrder` và `locale`. Identity áp dụng thứ tự sắp xếp trước khi trả danh sách cho BFF. [Tham số sắp xếp](instructions/rbac.md#sắp-xếp-danh-sách)

Dashboard dùng `PATCH /api/role/:id` để lưu thông tin và thay đổi quyền. Cập nhật BFF và Identity cùng bản triển khai để dùng RPC v1 `PatchRole`. [Hợp đồng cập nhật vai trò](instructions/rbac.md#http-api)

BFF gọi Identity qua `IDENTITY_SERVICE_HOST` và `IDENTITY_SERVICE_PORT` (mặc định `localhost:5101`). Identity bind theo `GRPC_BIND_HOST`. Chỉ cho service tin cậy truy cập cổng gRPC nội bộ.
