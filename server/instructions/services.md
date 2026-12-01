# Bản đồ backend

Backend có tám app Nx. BFF phục vụ HTTP, Identity quản lý hồ sơ và vai trò, Notification gửi email qua Resend, Audit ghi và tra cứu lịch sử quản trị, Media xử lý upload ảnh công khai. Booking, Payment và AI Agent đã có entrypoint gRPC và các module Nest cho nghiệp vụ. Phần nghiệp vụ, Kafka, Saga và kết nối mô hình AI dưới đây là thiết kế để thảo luận.

Sơ đồ dưới đây thể hiện luồng đích. Mũi tên gRPC biểu thị một lời gọi cần kết quả ngay. Sự kiện Kafka cho phép bên nhận tiếp tục xử lý sau khi bên phát đã ghi nhận thay đổi.

```mermaid
flowchart LR
    Web[Web và admin] --> BFF
    BFF --> Identity
    BFF -->|Đọc nhật ký quản trị| Audit
    BFF -->|Ký, xác nhận và tra ảnh| Media
    Web -->|Upload ảnh| Cloudinary
    Media -->|Đọc metadata ảnh| Cloudinary
    Identity -->|Gửi mục chờ đã lưu| Audit
    Identity -->|Email xác thực và đặt lại mật khẩu| Notification
    subgraph Booking
        Catalog[catalog]
        Reservation[departure và reservation]
        Checkout[checkout]
    end
    Notification[Notification] -->|Gửi email| Resend
    BFF --> Catalog
    BFF --> Reservation
    BFF --> Notification
    BFF --> Agent[AI Agent]
    Agent -->|Tra tour| Catalog
    Agent -->|Tra chỗ hoặc đặt đã xác nhận| Reservation
    Reservation --> Checkout
    Checkout -->|Yêu cầu thu hoặc hoàn tiền| Payment
    Payment -->|PaymentSucceeded| Kafka
    Kafka -->|Kết quả thanh toán| Checkout
    Checkout -->|BookingConfirmed| Kafka
    Kafka -->|Đơn đã xác nhận| Notification
```

## Bên trong mỗi service

Booking, Payment và AI Agent đã đăng ký tất cả module trong bảng với `AppModule` của từng app. Mỗi module có file `<module>.module.ts` và bốn thư mục `controllers/`, `mappers/`, `repositories/`, `services/` theo mẫu Identity. Các module nghiệp vụ có controller, service và repository dạng khung. Thư mục chưa có mã dùng `.gitkeep` để xuất hiện trong Git. Ba app đang lắng nghe gRPC với proto chỉ khai báo tên package. Khi thêm RPC đầu tiên cho một app, sinh lại contract và bỏ tùy chọn `registerPackage: false` trong `src/main.ts` của app đó để Nest đăng ký package. BFF, Identity, Notification và Audit đã nối các luồng quản trị tài khoản, vai trò và nhật ký trong phạm vi bên dưới.

| App và cổng mặc định       | Module                                                                                              | Trách nhiệm và dữ liệu sở hữu                                                                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bff` · HTTP 3300          | `auth`, `user`, `role`, `audit`, `media`; tiếp theo là `catalog`, `booking`, `notification`, `chat` | Nhận request web/admin, kiểm tra quyền, chuyển danh tính caller và tổng hợp response. Ví dụ trang chi tiết lấy nội dung tour và ngày còn chỗ qua Booking.                                                |
| `identity` · gRPC 5101     | `auth`, `user`, `role`, `audit-outbox`, `site-settings`                                             | Identity sở hữu thông tin đăng nhập, hồ sơ, vai trò, phiên, mục nhật ký chờ gửi và cài đặt website trong MongoDB. Identity cấp JWT qua gRPC. BFF xác minh JWT và tra quyền theo role hiện tại qua Redis. |
| `booking` · gRPC 5103      | `catalog`, `departure`, `reservation`, `checkout`                                                   | Catalog quản lý tour, điểm đến, lịch trình và chính sách. Departure quản lý chuyến, giá và sức chứa. Reservation lưu đơn và lượt giữ chỗ. Checkout điều phối Saga.                                       |
| `payment` · gRPC 5104      | `transaction`, `refund`, `provider`                                                                 | Transaction theo dõi số tiền, tiền tệ, mã tham chiếu và trạng thái giao dịch. Refund theo dõi yêu cầu và kết quả hoàn. Provider tích hợp cổng thanh toán, xác minh chữ ký callback và đối soát.          |
| `notification` · gRPC 5105 | `notification`                                                                                      | Nhận RPC `SendEmail`, gửi thư qua Resend và trả mã thư khi nhà cung cấp tiếp nhận. Hộp thư, trạng thái đã đọc và gửi lại theo sự kiện là các chức năng dự kiến.                                          |
| `ai-agent` · gRPC 5106     | `conversation`, `agent`, `tools`                                                                    | Conversation lưu hội thoại theo người dùng. Agent dựng ngữ cảnh, gọi mô hình và chọn công cụ được phép. Tools gọi Booking để tìm tour, tra giá/chỗ và tạo yêu cầu đã được khách xác nhận.                |
| `audit` · gRPC 5107        | `audit`                                                                                             | Audit sở hữu lịch sử quản trị trong MongoDB. App nhận sự kiện theo `eventId` và tra cứu theo thời gian, hành động, người thực hiện hoặc đối tượng.                                                       |
| `media` · gRPC 5108        | `media`                                                                                             | Media cấp chữ ký và xác nhận ảnh Cloudinary. MongoDB lưu chủ phiên, trạng thái và metadata ảnh theo `mediaId`.                                                                                           |

Ví dụ với một tour Hà Giang, module `catalog` của Booking sở hữu lịch trình ba ngày. Module `departure` sở hữu chuyến ngày cụ thể, giá của chuyến và hai chỗ khách muốn giữ. Payment sở hữu giao dịch tương ứng với số tiền của đơn. Khi tour đổi nội dung hoặc giá cho các chuyến sau, Booking vẫn đọc được giá đã chốt của đơn cũ.

## Đọc bộ khung trong repo

1. Mở [điểm khởi động Booking](../apps/booking/src/main.ts) và [AppModule](../apps/booking/src/app/app.module.ts) để xem cách app lắng nghe gRPC và đăng ký các module nghiệp vụ.
2. Khi triển khai nghiệp vụ đầu tiên, bổ sung xử lý trong module tương ứng theo [module user đang chạy trong Identity](../apps/identity/src/app/modules/user/user.module.ts). Ví dụ, giữ chỗ cần controller nhận lệnh, service áp dụng điều kiện và repository ghi đơn cùng số chỗ. Dữ liệu và quy tắc nằm trong app sở hữu nghiệp vụ.

## Ghi và tra cứu lịch sử quản trị

Identity ghi thay đổi và mục `audit_outbox` trong cùng giao dịch MongoDB. Phạm vi gồm tạo, sửa, xóa vai trò, tạo tài khoản bằng thao tác quản trị, sửa thông tin tài khoản, gán vai trò, khóa và mở khóa. Sự kiện lưu tên tại lúc thao tác. Với ngày sinh, số điện thoại và địa chỉ, nhật ký chỉ ghi nhận trường đã thay đổi. Lời mời tạo hồ sơ trước khi gửi email. Lưu lại giá trị y nguyên, thao tác bị từ chối và giao dịch hoàn tác không sinh mục mới.

Identity gửi qua `AppendAuditEvent` sau khi giao dịch hoàn tất. Nếu Audit tạm dừng, Identity thử lại với cùng `eventId`, `processId` và nội dung. Audit trả xác nhận cho sự kiện trùng nội dung, rồi Identity dọn mục chờ gửi. Các sự kiện chỉ chứa trường nghiệp vụ đã chọn, không chứa credential hoặc token. [Contract Audit v1](../libs/interfaces/src/lib/proto/audit/v1/audit.proto)

BFF đọc `ListAuditEvents` qua `GET /api/audit/events`. Query nhận `from` và `to` dạng UTC với khoảng `[from, to)`, `search` theo tên người thực hiện hoặc đối tượng, `action` hoặc nhiều tham số `actions`, cùng `limit` từ 1 đến 100. Khi gửi `page` bắt đầu từ 1, response có `events`, `total` sau khi lọc và số lượng từng hành động theo các bộ lọc còn lại. Luồng dùng cursor trả `events` và `nextCursor` khi còn dữ liệu. Hai cách phân trang mặc định xếp bản ghi mới nhất trước. Gửi cursor với cùng bộ lọc. [Quyền truy cập](rbac.md#cơ-chế-kiểm-tra)

Khi dùng `page`, gửi `sortBy` để sắp xếp theo `action`, `target`, `actor` hoặc `time`. `sortOrder` nhận `asc` hoặc `desc` và mặc định là `asc` khi có `sortBy`. `locale` nhận `vi` hoặc `en` và mặc định là `vi`. Audit sắp xếp theo nhãn hiển thị của ngôn ngữ đã chọn trước khi lấy các dòng của trang.

## Upload ảnh dùng chung

1. Gọi `POST /api/media/uploads` với `mimeType` và `bytes`. Media tạo hồ sơ `pending` theo người dùng đã đăng nhập. BFF trả HTTP `201` với `data` gồm `mediaId`, `uploadUrl`, `fields` và `expiresAt`.
2. Tạo `FormData` từ các trường trong `fields` và file ở trường `file`, rồi gửi `POST` tới `uploadUrl`. Giữ bearer token của ứng dụng ở request BFF. Chữ ký Cloudinary có hiệu lực một giờ. [Upload từ trình duyệt](https://cloudinary.com/documentation/client_side_uploading) · [Chữ ký upload](https://cloudinary.com/documentation/authentication_signatures)
3. Sau khi Cloudinary nhận file, chủ phiên gọi `POST /api/media/uploads/:mediaId/confirm`. Media đọc metadata từ Cloudinary bằng `public_id` đã lưu. Ảnh JPEG, PNG, WebP, SVG và ICO có giới hạn 10.000.000 byte, được kiểm tra qua kích thước khai báo khi cấp chữ ký và kích thước thực tế khi xác nhận. Kết quả xác nhận và `GET /api/media/:mediaId` trả `mediaId`, `url`, `format`, `bytes`, `width` và `height`.

Phiên tải SVG ký kèm `transformation=fl_sanitize` để Cloudinary lọc nội dung SVG trước khi lưu. [Lọc SVG](https://cloudinary.com/documentation/transformation_reference#fl_sanitize) · [Biến đổi trước khi lưu](https://cloudinary.com/documentation/eager_and_incoming_transformations#incoming_transformations)

Khi Cloudinary chưa thấy ảnh, xác nhận trả `409` và có thể thử lại với cùng `mediaId`. Nếu ảnh đã được tải lên, có thể xác nhận sau khi chữ ký hết hạn. Phiên sai chủ hoặc ảnh chưa `ready` khi tra cứu trả `404`. Các chức năng có thể lưu `mediaId` trong hồ sơ nghiệp vụ và dùng URL ảnh công khai ở CDN sau khi lấy hồ sơ. [Contract Media v1](../libs/interfaces/src/lib/proto/media/v1/media.proto) · [Quyền API](rbac.md#cơ-chế-kiểm-tra)

Dùng `status: pending` và `createdAt` trong collection `media_assets` của database `media` để rà các phiên bỏ dở. `publicId` nối phiên với ảnh tương ứng trong Cloudinary nếu file đã được tải lên.

## Cài đặt website

`GET /api/site-settings` đọc bộ cấu hình công khai. `data` là `null` trước lần lưu đầu tiên. Sau khi có dữ liệu, `data` gồm `version`, `values` (tên, khẩu hiệu vi/en, liên hệ và SEO vi/en), cùng metadata `logo`, `favicon` và `sharingImage` nếu đã chọn ảnh.

`PUT /api/site-settings` nhận `version`, `values` và ba trường `logoMediaId`, `faviconMediaId`, `sharingImageMediaId`. Gửi `version: 0` cho lần lưu đầu tiên và chuỗi rỗng cho vị trí dùng ảnh mặc định. Identity dùng `GetMediaById` để tra ảnh mới đã xác nhận trong Media, lưu ID cùng metadata trong một lần ghi và trả cấu hình mới. Request gửi phiên bản cũ trả 409 với `SITE_SETTINGS_CHANGED`. Ảnh chưa xác nhận hoặc không tồn tại trả 400 với `SITE_SETTINGS_IMAGE_NOT_READY`. [Quyền API](rbac.md#http-api)

Logo và favicon dùng được SVG. Favicon nhận thêm ICO với MIME `image/vnd.microsoft.icon` hoặc `image/x-icon`. Gán ICO cho logo trả 400 với `SITE_SETTINGS_LOGO_FORMAT`. Ảnh chia sẻ SEO dùng JPEG, PNG và WebP. Gán SVG hoặc ICO cho ảnh chia sẻ trả 400 với `SITE_SETTINGS_SHARING_IMAGE_FORMAT`.

## Luồng đặt tour qua AI và thanh toán dự kiến

| Khi nào                              | Bên xử lý                                                                            | Kết quả                                                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Khách hỏi tour và giá cho hai người  | BFF gọi AI Agent. Agent tra tour và chỗ qua gRPC của Booking                         | Khách thấy lịch trình, ngày đi, giá và số chỗ tại thời điểm hỏi.                                                                                                                                                     |
| Khách xác nhận ngày, số người và giá | Booking nhận cùng lệnh đặt chỗ từ web hoặc công cụ của agent                         | Kiểm tra danh tính, giá và tồn chỗ. Ghi đơn chờ thanh toán cùng lượt giữ chỗ trong một giao dịch cục bộ. Giá thay đổi thì yêu cầu khách xác nhận lại.                                                                |
| Cần thu tiền                         | Checkout của Booking gửi yêu cầu tạo giao dịch cho Payment                           | Payment dùng mã yêu cầu để tránh tạo hai giao dịch khi retry. Webhook từ nhà cung cấp đi qua cổng HTTP và được Payment xác minh trên dữ liệu gốc trước khi ghi nhận.                                                 |
| Thanh toán thành công                | Payment phát `PaymentSucceeded` qua Kafka. Booking xử lý theo trạng thái lưu của đơn | Nếu lượt giữ còn hiệu lực, xác nhận đơn và phát `BookingConfirmed`. App Notification nhận sự kiện để tạo thông báo và gửi tin.                                                                                       |
| Hết hạn hoặc thanh toán đến muộn     | Checkout xử lý hết hạn và kết quả thanh toán bằng cập nhật có điều kiện              | Trả chỗ đúng một lần. Nếu tiền đã thu sau khi chỗ được giải phóng, phương án đề xuất là yêu cầu hoàn, theo dõi đến khi Payment xác nhận thành công hoặc cần đối soát. Chính sách hoàn cụ thể cần chốt với nghiệp vụ. |

Kafka phục vụ chuyển sự kiện giữa các app. Khi triển khai, mỗi service ghi thay đổi và bản ghi sự kiện chờ phát (outbox) trong cùng giao dịch. Dùng `bookingId` để liên kết luồng, `eventId` để nhận diện sự kiện lặp. Consumer ghi dấu đã xử lý cùng thay đổi nghiệp vụ. Yêu cầu thu hoặc hoàn tiền cần mã chống lặp riêng tại cổng thanh toán. Trạng thái Saga được lưu bền trong Booking để có thể tiếp tục sau khi tiến trình khởi động lại.

Agent chỉ nhận kết quả từ các công cụ đã đăng ký và chuyển quyền của người đang thao tác. Nội dung chat không đủ để xác nhận đã thu tiền, cấp quyền quản trị hoặc ghi đè số chỗ. Tìm tour và tra giá có thể thực hiện ngay. Lệnh tạo đơn cần xác nhận của khách gắn với chuyến, giá và số người cụ thể.

## Cấu hình và seed

Booking, Payment và AI Agent dùng cùng mẫu cấu hình với Identity. `src/configuration/index.ts` khai báo `GRPC_SERV`, `APP_CONFIG` và cấu hình database. `src/main.ts` chọn địa chỉ lắng nghe bằng `grpcServerOptions`.

| App      | Cấu hình database             | Biến trong `server/.env`    | Giá trị mẫu |
| -------- | ----------------------------- | --------------------------- | ----------- |
| Identity | `MONGO_CONFIG` (MongoDB)      | `IDENTITY_MONGODB_DB_NAME`  | `identity`  |
| Booking  | `TYPEORM_CONFIG` (PostgreSQL) | `BOOKING_POSTGRES_DATABASE` | `booking`   |
| Payment  | `TYPEORM_CONFIG` (PostgreSQL) | `PAYMENT_POSTGRES_DATABASE` | `payment`   |
| AI Agent | `MONGO_CONFIG` (MongoDB)      | `AI_AGENT_MONGODB_DB_NAME`  | `ai_agent`  |
| Audit    | `MONGO_CONFIG` (MongoDB)      | `AUDIT_MONGODB_DB_NAME`     | `audit`     |
| Media    | `MONGO_CONFIG` (MongoDB)      | `MEDIA_MONGODB_DB_NAME`     | `media`     |

Booking và Payment dùng chung `TYPEORM_HOST`, `TYPEORM_PORT`, `TYPEORM_USERNAME` và `TYPEORM_PASSWORD`. Identity, AI Agent, Audit và Media cùng lấy địa chỉ MongoDB từ `MONGODB_URL`.

Trên volume mới, Docker Compose khởi tạo database PostgreSQL `backend_app`. Hiện Booking và Payment chỉ nạp cấu hình. Khi bật kết nối TypeORM cho từng app, cần tạo database theo tên đã cấu hình trước khi chạy migration.

Từ thư mục `server`, chạy `npx nx run identity:seed` hoặc `npx nx run ai-agent:seed` để nạp dữ liệu vào MongoDB của app tương ứng. AI Agent hiện chưa có dữ liệu mẫu. Booking và Payment sẽ cần target seed PostgreSQL khi có dữ liệu mẫu.

## Chạy thử

Từ `server` dùng `npx nx serve audit` hoặc `npx nx serve media` để chạy một app. `npm run dev-lite` chạy BFF, Identity, Notification, Audit và Media. `npm run dev` chạy cả tám app. Có thể đổi cổng qua `<SERVICE>_SERVICE_PORT` trong [cấu hình mẫu](../.env.example).
