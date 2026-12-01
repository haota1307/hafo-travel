# Xác thực và RBAC

## Mô hình hiện tại

Identity lưu hồ sơ, role và permission trong MongoDB. Hồ sơ mới có `userId` dạng UUID do Identity cấp.

Mỗi user có đúng một role. Quyền hiệu lực lấy từ danh sách quyền đã lưu của role đó. Seed cấp danh sách quyền cụ thể cho `administrator`. Contract giữ trường `roles` dạng mảng đúng một phần tử khi tạo user hoặc thay role. HTTP DTO, service gRPC và schema MongoDB cùng kiểm tra ràng buộc này.

Mã role (`name`) là duy nhất, bắt đầu bằng chữ thường, dùng chữ thường, số, gạch dưới hoặc gạch ngang và dài tối đa 64 ký tự. Vai trò tùy chỉnh có tên tiếng Việt (`displayNameVi`) và tiếng Anh (`displayNameEn`). API tiếp nhận từng tên khi có gửi, cắt khoảng trắng hai đầu và kiểm tra độ dài từ 1 đến 100 ký tự. Trường `displayName` lưu tên chung của dữ liệu cũ. Permission phải thuộc enum `PERMISSION`. Thêm nghiệp vụ mới cần bổ sung permission và gắn vào endpoint tương ứng. Mã `user.delete` được giữ để tương thích với vai trò đã lưu và được ẩn trên giao diện phân quyền.

## Cơ chế kiểm tra

Danh mục `PERMISSION` gồm quyền UI và quyền API. Trang Tài khoản dùng `UI:dashboard/users` và trang Tổng quan dùng `UI:dashboard`. Trang Vai trò dùng `UI:dashboard/roles` và trang Phân quyền dùng `UI:dashboard/permissions`. BFF kiểm tra quyền nghiệp vụ cho từng API và trả quyền hiệu lực qua `GET /user/me`. Với bản ghi cũ, Next cho `administrator` đã có quyền Vai trò truy cập thêm trang Phân quyền. Người có `role.update` dùng `PATCH /role/:id` để sửa từng phần của role tùy chỉnh. API làm mới cache quyền khi ghi.

Ô **Xem** của **Nhật ký quản trị** cấp hoặc thu hồi `UI:dashboard/audit-logs` và `audit.get_all`. Trang và BFF kiểm tra quyền tương ứng. Với database đang dùng, cập nhật riêng role `administrator` theo hướng dẫn nâng cấp. [Cấu hình và chạy](../README.md#cấu-hình-và-chạy)

Media kiểm tra `media.upload` khi cấp chữ ký và xác nhận, `media.get_by_id` khi đọc hồ sơ. Chỉ chủ phiên đã đăng nhập được xác nhận upload. Seed cấp hai quyền cho `administrator` trên DB mới. Với DB đang dùng, cấp bổ sung cho role theo hướng dẫn nâng cấp. [Cấu hình và chạy](../README.md#cấu-hình-và-chạy)

Ở hàng **Cài đặt website**, ô **Xem** cấp `UI:dashboard/site-settings`, ô **Sửa** cấp `site-settings.update` và `media.upload`. BFF yêu cầu quyền vào trang và quyền cập nhật cùng lúc khi lưu. `GET /api/site-settings` công khai để Next đọc nhận diện, liên hệ và SEO khi render. [Luồng lưu và đọc cài đặt](services.md#cài-đặt-website)

- `UserGuard` yêu cầu bearer token cho route bảo vệ. BFF xác minh chữ ký HS256, issuer, audience và thời hạn. Access JWT chứa `sub`, `profileId` và `roleId` tại thời điểm cấp. BFF tra role hiện tại theo `userId` và quyền đã lưu theo `roleId`. Hai giá trị được cache riêng trong Redis để các user cùng role dùng chung danh sách quyền. Route public có khai báo permission vẫn yêu cầu xác thực.
- Khi thiếu cache, BFF lấy dữ liệu từ Identity qua gRPC. Identity đánh dấu key trước khi ghi thay đổi role hoặc gán lại role cho user. Trong lúc ghi, request đọc trực tiếp từ Identity. Khi ghi xong, Identity xóa key liên quan. Request sau đó nhận quyền mới ngay cả khi dùng access token đã cấp. Kết quả đọc bắt đầu trước khi đổi quyền không thể ghi đè cache mới.
- BFF và Identity dùng chung Redis và cùng phiên bản ứng dụng để đồng bộ cache phân quyền. TTL lấy từ `REDIS_TTL` (giây). Nếu Redis lỗi khi đọc quyền, guard tra Identity. Nếu Identity không thể đánh dấu key trên Redis trước khi ghi, thao tác thay đổi phân quyền trả 503.
- Nếu Redis lỗi khi dọn dấu đang ghi, Identity ghi cảnh báo và giữ kết quả gốc của thao tác MongoDB. Dấu còn lại khiến BFF đọc trực tiếp từ Identity cho đến khi dấu được dọn hoặc hết TTL.
- `PermissionGuard` yêu cầu đủ tất cả permission khai báo, trả 401 khi thiếu xác thực và 403 khi thiếu quyền.
- Role ID phải hợp lệ và tồn tại trước khi gán. Tạo user kiểm tra role trước khi lưu hồ sơ. Mảng role rỗng hoặc nhiều hơn một phần tử trả 400.
- Cả hai endpoint gán role trả 403 khi đối tượng là tài khoản đang đăng nhập hoặc admin bootstrap. BFF lấy `actor_user_id` từ phiên đã xác thực cho các RPC ghi quản trị. Identity cần ID người thao tác để lưu nhật ký trong cùng giao dịch với thay đổi.
- Không xóa role đang được user sử dụng; API trả 409. Cần chuyển user sang role khác trước khi xóa. Role có thể có permission rỗng nếu user không được thực hiện tác vụ quản trị.
- `administrator` và `client` là role hệ thống. Yêu cầu sửa hoặc xóa hai role này trả 403 với `message: "ROLE_SYSTEM_PROTECTED"`. Yêu cầu tạo hoặc đổi mã của role tùy chỉnh sang hai mã này trả 409 với `message: "ROLE_NAME_RESERVED"`.
- Identity xử lý lần lượt các thao tác sửa, xóa và gán liên quan đến cùng một role. Kiểm tra role tồn tại hoặc đang được sử dụng nằm trong cùng lượt ghi, gồm cả lúc tạo hồ sơ và tự đăng ký. Việc điều phối chạy trong tiến trình Identity đang xử lý thao tác ghi.

## HTTP API

Các route dưới đây yêu cầu bearer hợp lệ và dùng prefix mẫu `/api`.

| Method | Endpoint                          | Quyền                                                 | Dữ liệu/kết quả                                                                                   |
| ------ | --------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| GET    | `/user/me`                        | Đăng nhập                                             | `{ user, permissions }` theo [hợp đồng phiên](#api-đăng-nhập-và-vòng-đời-phiên)                    |
| POST   | `/user`                           | `user.create` + `user.assign_roles`                   | Tạo user với đúng một role; kết quả là chuỗi thông báo                                            |
| PATCH  | `/user/:userId/roles`             | `user.assign_roles`                                   | `{ roles: [roleId] }` thay role hiện tại; trả hồ sơ mới                                           |
| GET    | `/role/permissions`               | `role.get_all`                                        | Danh sách permission hợp lệ                                                                       |
| GET    | `/role`                           | `role.get_all`                                        | Danh sách role kèm `memberCount`, chưa phân trang                                                 |
| GET    | `/role/:id`                       | `role.get_by_id`                                      | Chi tiết role kèm `memberCount`                                                                   |
| POST   | `/role`                           | `role.create`                                         | Tạo role                                                                                          |
| PUT    | `/role/:id`                       | `role.update`                                         | Thay mã, mô tả, quyền và tên hiển thị khi có gửi                                                  |
| PATCH  | `/role/:id`                       | `role.update`                                         | Cập nhật trường được gửi, thêm hoặc gỡ quyền                                                      |
| GET    | `/audit/events`                   | `audit.get_all`                                       | `{ events, total, actionCounts }` khi dùng `page`, hoặc `{ events, nextCursor? }` khi dùng cursor |
| POST   | `/media/uploads`                  | `media.upload`                                        | Tạo phiên upload ảnh và trả các trường form đã ký                                                 |
| POST   | `/media/uploads/:mediaId/confirm` | `media.upload`                                        | Chủ phiên xác nhận ảnh và nhận hồ sơ `ready`                                                      |
| GET    | `/media/:mediaId`                 | `media.get_by_id`                                     | Đọc hồ sơ ảnh `ready`                                                                             |
| PUT    | `/site-settings`                  | `UI:dashboard/site-settings` + `site-settings.update` | Lưu cấu hình website và trả dữ liệu đã lưu                                                        |
| DELETE | `/role/:id`                       | `role.delete`                                         | Xóa role chưa được sử dụng; role đang được gán trả 409                                            |

`:userId` là trường `user.userId` của hồ sơ. `:id` và phần tử trong `roles` là ID MongoDB của role.

Body tạo/thay role:

```json
{
  "name": "operator",
  "displayNameVi": "Điều hành tour",
  "displayNameEn": "Tour operator",
  "description": "Nhân viên được tạo hồ sơ người dùng",
  "permissions": ["user.create"]
}
```

PUT giữ giá trị đã lưu của từng trường tên bị bỏ qua trong body. POST và PUT trả role sau khi lưu. Response cấp `displayName` cho client cũ theo thứ tự tên chung đã lưu, tên tiếng Việt, rồi tên tiếng Anh. Hai API đọc role trả số tài khoản đang được gán, kể cả khách hàng, tài khoản chờ kích hoạt hoặc bị khóa. Mỗi tài khoản được đếm một lần cho mỗi role. Hồ sơ người dùng và tra cứu quyền tại guard dùng dữ liệu role không có số tài khoản.

PATCH nhận các trường tùy chọn `name`, `description`, `displayName`, `displayNameVi`, `displayNameEn`, `grantPermissions` và `revokePermissions`. Mỗi mã quyền chỉ xuất hiện một lần trong một request. Identity áp dụng thay đổi trên quyền hiện tại trong lượt ghi của role, thêm quyền đọc cần thiết và giữ quyền đọc khi thao tác khác vẫn cần đến. Điều kiện ghi kiểm tra danh sách quyền đã đọc. Nếu danh sách đổi giữa lúc đọc và ghi, API trả 409 với `message: "ROLE_PERMISSIONS_CHANGED"`. PATCH trả role sau khi xử lý.

Người có `user.assign_roles` có thể cấp mọi role hiện có, gồm administrator. Người có quyền tạo/sửa role tùy chỉnh có thể cấp mọi permission trong danh mục.

### Tài khoản nội bộ

Identity đưa tài khoản có đúng một vai trò và ít nhất một quyền UI dashboard được định nghĩa trong RBAC vào danh sách. Việc sửa quyền của vai trò có thể làm tài khoản xuất hiện hoặc rời danh sách.

| Method | Endpoint                            | Quyền                               | Dữ liệu/kết quả                                                |
| ------ | ----------------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| GET    | `/user/internal`                    | `user.get_all`                      | Mảng hồ sơ nội bộ                                              |
| GET    | `/user/internal/:userId`            | `user.get_by_id`                    | Hồ sơ nội bộ                                                   |
| POST   | `/user/internal`                    | `user.create` + `user.assign_roles` | Họ tên, email, `roles: [roleId]`, `locale`; tạo và gửi lời mời |
| POST   | `/user/internal/:userId/invitation` | `user.create` + `user.assign_roles` | `{ locale }`; gửi lời mời cho hồ sơ chờ kích hoạt              |
| PATCH  | `/user/internal/:userId`            | `user.update`                       | Các trường hồ sơ cần sửa. Trả hồ sơ đã cập nhật               |
| PATCH  | `/user/internal/:userId/roles`      | `user.assign_roles`                 | `{ roles: [roleId] }`; trả hồ sơ đã cập nhật                   |
| PATCH  | `/user/internal/:userId/status`     | `user.update`                       | `{ locked: boolean }`; trả hồ sơ đã cập nhật                   |

- PATCH hồ sơ nội bộ và khách hàng nhận các trường cần sửa trong `firstName`, `lastName`, `birthDate` (YYYY-MM-DD), `phoneNumber` và `address`. Ba trường mới là tùy chọn, có trong hồ sơ chi tiết khi đã lưu. Bỏ qua trường để giữ giá trị, gửi chuỗi rỗng để xóa ngày sinh, số điện thoại hoặc địa chỉ.
- Hồ sơ gồm `userId`, `firstName`, `lastName`, `email`, `role: { id, name, displayName?, displayNameVi?, displayNameEn? }`, `status`, `accessProtected`, `createdAt` và `updatedAt`. Trạng thái là `pending` khi chưa có phương thức đăng nhập, `active` khi đã có phương thức đăng nhập, và `locked` khi bị khóa.
- Khi tạo hoặc đổi vai trò nội bộ, vai trò được gán phải có quyền dashboard. Endpoint trạng thái nội bộ cũng bảo vệ tài khoản đang đăng nhập và admin bootstrap.
- Tạo lời mời trả 409 nếu email trùng với hồ sơ đã có. Tạo và gửi lại trả `{ user, invitationDelivery }`. `sent` nghĩa là Notification đã xác nhận nhà cung cấp tiếp nhận. Với `unconfirmed`, quản trị viên có thể gửi lại từ hồ sơ chờ kích hoạt.
- `POST /api/auth/accept-invitation` nhận `{ token, password }` qua luồng cùng origin của Next. Token có mục đích riêng và hạn 30 phút. Identity xác nhận email và lưu mật khẩu qua một lần ghi có điều kiện. Sau khi kích hoạt hoặc khi tài khoản bị khóa, các liên kết đang chờ mất hiệu lực.
- Khi khóa, Identity chặn đăng nhập và đổi phiên bản phiên để thu hồi access token lẫn refresh token. BFF kiểm tra phiên bản access qua cache người dùng. Khi mở khóa, người dùng cần đăng nhập lại. Hồ sơ cũ không có trạng thái khóa được đọc như tài khoản chưa khóa.

### Sắp xếp danh sách

Identity dùng [`normalizeListSort`](../libs/utils/src/lib/list-sort.util.ts) để kiểm tra và chuẩn hóa tùy chọn sắp xếp cho danh sách vai trò và tài khoản nội bộ.

`GET /role` và `GET /user/internal` nhận `sortBy`, `sortOrder` và `locale` qua query string. `sortOrder` mặc định là `asc` và nhận `asc` hoặc `desc`. `locale` mặc định là `vi` và nhận `vi` hoặc `en`. Khi gửi `sortBy`, Identity sắp xếp toàn bộ kết quả theo cột tương ứng rồi trả mảng. Các giá trị bằng nhau được xếp theo ID tăng dần.

| Endpoint         | Cột được hỗ trợ                                                                     |
| ---------------- | ----------------------------------------------------------------------------------- |
| `/role`          | `name` (tên hiển thị), `code` (mã), `scope` (phạm vi), `members` (số tài khoản)     |
| `/user/internal` | `name` (họ tên), `email`, `role` (tên vai trò hiển thị), `status` (nhãn trạng thái) |

Tên hiển thị và trạng thái dùng quy tắc của locale được chọn. Phạm vi quyền được xếp theo số trang quản trị rồi theo số quyền API. Ví dụ `GET /role?sortBy=name&sortOrder=desc&locale=vi` trả vai trò theo tên hiển thị tiếng Việt giảm dần.

## Tài khoản khách hàng

`GET /api/user/customers` yêu cầu `customer.get_all`. Trang dashboard dùng `UI:dashboard/customers`; cấp quyền **Xem** ở hàng **Khách hàng** sẽ cấp cả hai mã. Vai trò hệ thống `administrator` đã có cả `UI:dashboard/users` và `user.get_all` nhận hai quyền xem khách hàng khi Identity trả quyền hiệu lực.

Danh sách nhận `page` từ 1, `limit` từ 1 đến 50, `search` tối đa 100 ký tự, bộ lọc `status` lặp lại được và các tham số `sortBy` (name, email, status, createdAt), `sortOrder`, `locale`. Identity giới hạn theo role `client`, sắp xếp trước khi phân trang, mặc định ngày tạo giảm dần. Response có `customers`, `total` và `statusCounts` cho toàn bộ kết quả tìm kiếm.

| HTTP | Đường dẫn dưới `/api/user/customers` | Quyền | Thao tác |
| --- | --- | --- | --- |
| GET | `/:userId` | `customer.get_all` | Xem chi tiết |
| POST | `/` | `customer.create` | Tạo tài khoản chờ, gửi lời mời xác minh email và đặt mật khẩu |
| POST | `/:userId/invitation` | `customer.create` | Gửi lại lời mời chờ kích hoạt |
| PATCH | `/:userId` | `customer.update` | Sửa thông tin hồ sơ |
| PATCH | `/:userId/status` | `customer.update` | Khóa hoặc mở khóa |

Identity gán vai trò khách hàng khi tạo, kiểm tra lại vai trò đích khi ghi và dùng chung cơ chế nhật ký, kích hoạt và thu hồi phiên với tài khoản nội bộ. Hai ô **Tạo**, **Sửa** trên ma trận cấp quyền độc lập. Với quản trị viên hệ thống cũ đã có quyền tra cứu nội bộ, Identity ánh xạ thêm quyền tạo và sửa khách tương ứng từ `user.create` và `user.update`.

Trong Identity, `CustomerController` của module user nhận RPC danh sách, chi tiết, cập nhật và khóa khách. Module auth xử lý lời mời và kích hoạt. Các thao tác cập nhật trên cùng một khách được xếp lần lượt theo `userId` trong mỗi instance Identity. Lệnh ghi kiểm tra vai trò đích trong MongoDB. Danh sách và chi tiết dùng chung quy tắc trạng thái, với thông tin đăng nhập trống được tính như chưa có phương thức đăng nhập.

## Dữ liệu và seed role

### Cấp thông tin đăng nhập

Chạy công cụ từ `server` bằng Node trong phiên bản dự án. Hai biến `MONGODB_URL` và `IDENTITY_MONGODB_DB_NAME` chọn database đích. Truyền mật khẩu qua môi trường riêng của process hoặc secret manager. Bỏ biến mật khẩu sau khi chạy.

1. Chạy `node tools/auth-storage.cjs migrate` trước khi khởi động phiên bản mới. Migration tạo collection phiên, các index tra cứu token, TTL và index bảo đảm một tài khoản bootstrap. Có thể chạy lại. Nếu có xung đột index hoặc email trùng, công cụ dừng để người vận hành đối chiếu dữ liệu.
2. Trên DB mới, chạy `npx nx run identity:seed` để tạo role administrator. Với DB đang sử dụng, kiểm tra role đã tồn tại trước khi seed.
3. Để tạo tài khoản quản trị đầu tiên, đặt `ADMIN_ACCOUNT` (email), `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME` rồi chạy `node tools/provision-credentials.cjs administrator`. Email phải chưa thuộc hồ sơ khác. Lần chạy lại cùng tài khoản giữ nguyên mật khẩu.
4. Để cấp mật khẩu lần đầu cho hồ sơ có sẵn, đặt `AUTH_PROFILE_ID` bằng MongoDB `_id` và `AUTH_PROFILE_PASSWORD`, chạy `node tools/provision-credentials.cjs profile`. Công cụ giữ nguyên role và mật khẩu đã cấp. Hồ sơ cần có email hợp lệ, `userId` và đúng một role tồn tại. Mật khẩu mới cho cả quản trị viên và người dùng cần ít nhất 8 ký tự và tối đa 1.024 byte UTF-8.

### Khóa ký JWT

Identity ký JWT bằng HS256 với hai khóa riêng. `AC_TOKEN_KEY` dùng để ký access JWT và được cấp cho BFF để xác minh audience `bff`. Chỉ Identity cần `RF_TOKEN_KEY` để ký và xác minh refresh JWT có audience `identity-refresh` và `tokenUse=refresh`.

Khi chạy local, đặt hai giá trị khác nhau trong `server/.env`. Sinh độc lập mỗi khóa từ ít nhất 32 byte ngẫu nhiên cho từng môi trường. Có thể chạy `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` hai lần. Khi chuyển từ khóa dùng chung, có thể giữ giá trị cũ cho `AC_TOKEN_KEY` và sinh mới `RF_TOKEN_KEY`. Access JWT đã cấp còn hiệu lực đến hạn. Người dùng có refresh JWT ký bằng khóa cũ cần đăng nhập lại khi gia hạn phiên.

### API đăng nhập và vòng đời phiên

| HTTP tại BFF             | Dữ liệu gửi                                  | Kết quả trong `data`                                                                               |
| ------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `POST /api/auth/login`   | `{ email, password }`                        | `{ accessToken, refreshToken, accessExpiresIn, refreshExpiresIn }`                                 |
| `POST /api/auth/refresh` | `{ refreshToken }`                           | Cặp token mới và thời gian còn lại tính bằng giây                                                  |
| `GET /api/user/me`       | Header `Authorization: Bearer <accessToken>` | `{ user: { userId, firstName, lastName, email, roles: [{ id, name }] }, permissions }`              |
| `POST /api/auth/logout`  | `{ refreshToken }`                           | `{ loggedOut: true }`, có thể gọi lặp với cùng token                                               |

`GET /api/user/me` trả đúng một vai trò hiện tại trong `data.user.roles`. BFF trả danh sách quyền hiệu lực từ `UserGuard` tại `data.permissions`.

Login ưu tiên email khớp chính xác của hồ sơ cũ. Tài khoản tự đăng ký dùng email chữ thường. Email chưa có tài khoản, hồ sơ chưa cấp mật khẩu và mật khẩu sai đều trả 401 với cùng mã. Redis giới hạn mặc định 100 request mỗi phút theo địa chỉ kết nối và endpoint, riêng login thêm 10 lần mỗi phút theo email. Sau reverse proxy, nhiều người có thể dùng chung hạn mức IP. BFF trả 429 khi vượt hạn mức.

Identity băm mật khẩu bằng scrypt với salt riêng. Khi login hoặc refresh, Identity đọc hồ sơ cùng role hiện tại rồi ký access JWT cho BFF. `AUTH_ACCESS_TTL_SECONDS` mặc định 300, thời hạn thực tế tối đa 5 phút và được giới hạn bởi thời gian còn lại của phiên.

Refresh JWT có `jti` riêng cho mỗi lần cấp. `AUTH_REFRESH_TTL_SECONDS` mặc định 604800 (7 ngày), tính từ lần đăng nhập. Xoay token giữ nguyên mốc hết hạn đó. Khi refresh, Identity kiểm tra chữ ký và các claim rồi dùng bản băm SHA-256 của toàn bộ refresh JWT để tìm phiên còn hiệu lực trong MongoDB. Bản ghi phiên giữ bản băm refresh, ID hồ sơ và thời hạn. TTL index dọn phiên hết hạn.

Hai yêu cầu refresh cùng token chỉ có một yêu cầu thành công. Sau refresh, chỉ refresh token mới có thể gia hạn tiếp. Access JWT đã cấp tiếp tục dùng được đến `exp`, kể cả sau logout. Khi role hoặc quyền thay đổi, BFF áp dụng quyền mới ở request kế tiếp. Cookie ở trình duyệt được xóa sau khi logout thành công. Trong 30 giây, refresh token ngay trước đó vẫn có thể thu hồi cùng phiên để xử lý logout đồng thời. Mất kết nối ngay sau khi server xoay token có thể yêu cầu người dùng đăng nhập lại. Mỗi lần đăng nhập tạo phiên độc lập, logout chỉ thu hồi phiên được gửi.

Trình duyệt gọi Next `POST /api/auth/login`, `/api/auth/refresh`, `/api/auth/logout` trên cùng origin. Hai route sau đọc refresh cookie phía server. Cookie dùng HttpOnly, SameSite=Lax và trong production có Secure cùng tiền tố `__Host-`. Next chỉ trả trạng thái trong JSON. Xem [cấu hình client](../../client/README.md).

### Tự đăng ký và khôi phục tài khoản

| POST tại BFF                | Body                                   | Kết quả                                                                                              |
| --------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `/api/auth/register`        | `email, locale?`                       | Gửi liên kết xác thực cho email mới qua Notification.                                                |
| `/api/auth/verify-email`    | `token, firstName, lastName, password` | Tạo tài khoản đã xác thực với đúng role `client`.                                                    |
| `/api/auth/forgot-password` | `email, locale?`                       | Gửi liên kết cho tài khoản có mật khẩu. Response thành công giống nhau khi email không đủ điều kiện. |
| `/api/auth/reset-password`  | `token, password`                      | Đổi mật khẩu và phiên bản thông tin đăng nhập trong cùng thao tác MongoDB.                           |
| `/api/auth/google`          | `credential, emailToken?, locale?`     | Xác minh ID token Google cho đúng client ID và cấp cặp token phiên hiện có.                          |

Identity ký token liên kết 30 phút với audience riêng cho từng thao tác. Token nằm trong fragment của liên kết để Next chỉ nhận token qua POST khi người dùng gửi form. Đăng ký lưu email chữ thường, tạo hồ sơ khi người nhận chọn mật khẩu. Unique index email ngăn tạo lại tài khoản. Yêu cầu mới được gửi từ màn hình đăng ký hoặc quên mật khẩu. Sau khi đổi mật khẩu, các liên kết khôi phục và refresh token phiên bản cũ hết hiệu lực. Access token đã cấp còn hiệu lực tối đa 5 phút.

Với tài khoản Google dùng địa chỉ bên thứ ba ngoài Gmail và Google Workspace, lần tạo hoặc liên kết tài khoản đầu tiên cần mở liên kết email rồi chọn lại đúng tài khoản Google.

Sau khi gửi email xác nhận, BFF trả HTTP 403 với `message: "GOOGLE_EMAIL_CONFIRMATION_REQUIRED"`. Next chuyển mã này cho giao diện Google.

Google tra tài khoản bằng `sub` đã được xác minh. Khi chưa có liên kết, Identity dùng email đã xác minh để liên kết với tài khoản tự đăng ký bằng mật khẩu hoặc tạo tài khoản mới với role `client`. Với quản trị viên bootstrap có `initialAdministrator: true`, Gmail đã được Google xác minh và khớp chính xác với email lưu trong hồ sơ cũng đủ để liên kết. Liên kết giữ nguyên hồ sơ, mật khẩu và quyền. Hồ sơ không đủ điều kiện hoặc đã liên kết Google khác trả 409. Tài khoản chỉ dùng Google khôi phục quyền truy cập qua Google.

Migration `node tools/auth-storage.cjs migrate` tạo index duy nhất cho Google subject và thêm role `client` với danh sách quyền rỗng nếu thiếu. Seed cho DB mới chứa cả `administrator` và `client`. Hai endpoint gửi mail dùng cùng giới hạn theo email như login.

Role name có unique index. Nếu database cũ đã có tên role trùng nhau, cần xử lý dữ liệu trùng trước khi áp dụng index; không tự xóa/merge role. Không chạy seed chế độ prune lên dữ liệu đang sử dụng.

Dữ liệu user cũ chưa có role hoặc có nhiều role cần được chuyển về đúng một role hợp lệ. Thay đổi này không tự chạy migration hoặc sửa dữ liệu đang dùng.

## Ranh giới hiện tại và kiểm chứng

RBAC được áp dụng tại BFF HTTP. gRPC nội bộ chưa có TLS/workload identity hoặc kiểm tra quyền caller riêng; chỉ cho BFF/service tin cậy truy cập cổng 5101, không công bố chúng ra mạng không tin cậy. Khi triển khai service caller bên ngoài ranh giới này, phải bổ sung xác thực và ủy quyền tại service boundary.

Next nhận thông tin đăng nhập qua route cùng origin và trả cookie HttpOnly. Browser gọi `/api/backend/user/me` để lấy hồ sơ. Khi vận hành, đặt Next sau HTTPS và chỉ cho các service tin cậy truy cập BFF, Identity và MongoDB. Ở máy phát triển, dùng `GRPC_BIND_HOST=127.0.0.1`. Trong container, chỉ bind lên mạng nội bộ có kiểm soát.
