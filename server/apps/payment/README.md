# Tích hợp thanh toán chuyển khoản

Chạy từ thư mục `server`. Payment quản lý yêu cầu và giao dịch nhận tiền. BFF nhận webhook và kiểm tra quyền đối soát. Dịch vụ gọi gRPC quyết định trạng thái đơn và chỗ giữ. Có thể thử toàn bộ luồng local mà không chạy Booking.

## Chạy kiểm thử local

Dùng Node và `npm ci` theo [hướng dẫn backend](../../README.md). Chuẩn bị PostgreSQL thử nghiệm cho phép tạo và xóa schema, cùng [Kafka local](../../README.md#kafka-local) cho phép tạo và xóa topic. Đặt `PAYMENT_TEST_DATABASE_URL` thành URL PostgreSQL trong môi trường tiến trình chạy Jest. Nếu thiếu biến này các suite sẽ bị bỏ qua. `KAFKA_TEST_BROKERS` mặc định là `127.0.0.1:9092`.

```sh
node --experimental-vm-modules node_modules/jest/bin/jest.js --config apps/payment/jest.config.cts --runInBand --testTimeout=30000
```

Riêng [kiểm thử thanh toán đơn đặt tour qua BFF](tests/booking-payment-http.spec.ts) chỉ chạy khi có cả `PAYMENT_TEST_DATABASE_URL` và `BOOKING_TEST_DATABASE_URL`. Đặt thêm `OUTBOX_TEST_MONGODB_URL` trỏ tới MongoDB thử nghiệm để đối chiếu lịch sử với Nhật ký hệ thống sau khi Kafka xử lý.

Các [bộ kiểm thử](tests/) chạy Payment qua gRPC, dùng BFF qua HTTP cho webhook và thao tác nhân viên. Fixture tạo schema riêng, áp dụng migration và dùng topic, nhóm nhận riêng trên Kafka thật. Các ca dùng `test` ký dữ liệu ngay tại máy và giả lập phản hồi lịch sử. Không cần tài khoản SePay. Jest đóng dịch vụ, dọn schema và topic khi kết thúc. Dừng các dịch vụ hạ tầng tự bật sau khi dùng xong.

## Chạy dịch vụ ở chế độ mock

1. Chuẩn bị [môi trường backend](../../README.md#cấu-hình-và-chạy) và bật [Kafka](../../README.md#kafka-local). Trong [`.env`](../../.env.example), đặt `TYPEORM_HOST`, `TYPEORM_PORT`, `TYPEORM_USERNAME`, `TYPEORM_PASSWORD` cho PostgreSQL. Dùng riêng database, broker và địa chỉ BFF cho mỗi môi trường. Tên topic nghiệp vụ cố định.
2. Chọn các giá trị dưới đây. Chạy `npm run payment:migrate` cho database đích và `npm run kafka:init` để tạo topic trên broker local. Nếu dùng broker khác, đặt cả `KAFKA_INIT_BROKERS` khi chạy lệnh khởi tạo.
3. Bật `npx nx serve payment`. Khi cần HTTP, chạy thêm `npx nx serve bff` và `npx nx serve identity` với JWT theo [hướng dẫn tài khoản](../../README.md#khởi-tạo-tài-khoản). Chỉ mở gRPC trong mạng tin cậy.

```dotenv
PAYMENT_MODE=mock
PAYMENT_POSTGRES_DATABASE=payment_mock
PAYMENT_SERVICE_HOST=localhost
PAYMENT_SERVICE_PORT=5104
PAYMENT_CODE_PREFIX=DH
PAYMENT_EXPIRY_MINUTES=15
PAYMENT_SYNC_INTERVAL_MS=300000
KAFKA_ENABLED=true
KAFKA_BROKERS=127.0.0.1:9092
```

`mock` là mặc định. Số tài khoản `0000000000` và URL `qr.example.test` dùng để kiểm tra dữ liệu chuyển khoản. URL này không phục vụ ảnh QR thật. Chế độ này tắt đồng bộ định kỳ.

### Ví dụ bên gọi thay Booking

Ví dụ PowerShell dùng `grpcurl` và [payment.v1](../../libs/interfaces/src/lib/proto/payment/v1/payment.proto) với cổng local. Mỗi lần chạy tạo tham chiếu và khóa mới. Dừng sau bước tạo khi dùng Test Mode.

```powershell
$rpc = @('-plaintext', '-import-path', 'libs/interfaces/src/lib/proto', '-proto', 'payment/v1/payment.proto', '-d', '@', 'localhost:5104')
$order = [guid]::NewGuid().ToString()
$body = @{
  referenceId = $order
  collectionId = "$order-deposit"
  idempotencyKey = [guid]::NewGuid().ToString()
  amount = 3000000
  description = 'Dat coc'
  expiresInMinutes = 20
} | ConvertTo-Json
$payment = $body | grpcurl @rpc payment.v1.PaymentService/CreatePayment | ConvertFrom-Json
$payment
$payment.bankTransfer
```

Lưu `$body` trước khi gọi để có thể gửi lại nguyên dữ liệu và khóa nếu mất phản hồi. Trả về `paymentId`, `paymentCode`, `expiresAt`, trạng thái `PENDING` và `bankTransfer`. Đối chiếu tham số `acc`, `bank`, `amount`, `des` trên `qrCodeUrl` với số tài khoản, ngân hàng, số tiền VND và `transferContent`. Khi nhập tay, kiểm tra thêm `accountName`.

Chỉ trong `mock`, mô phỏng một lần chuyển và đọc lại trạng thái. Kết quả mong đợi là một `transactionId`, trạng thái `SUCCEEDED` và sự kiện cùng định danh giao dịch.

```powershell
@{
  providerTransactionId = [guid]::NewGuid().ToString()
  bankCode = $payment.bankTransfer.bankCode
  accountNumber = $payment.bankTransfer.accountNumber
  amount = $payment.amount
  content = $payment.paymentCode
  occurredAt = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
} | ConvertTo-Json | grpcurl @rpc payment.v1.PaymentService/SimulateTransfer
$id = @{ paymentId = $payment.paymentId } | ConvertTo-Json
$id | grpcurl @rpc payment.v1.PaymentService/GetPayment
```

Dùng `CancelPayment` với cùng dạng `$id` khi yêu cầu còn chờ. Phần còn lại 7 triệu dùng cùng `referenceId`, `collectionId` khác và khóa mới. Cấp lại sau `EXPIRED` giữ nguyên khoản thu và đổi khóa. Nếu đổi số tiền, hủy yêu cầu đang chờ và dùng khoản thu mới. Không cấp thêm mã cho khoản đã thành công.

## Kết nối SePay Test Mode

**Chưa kiểm chứng với SePay Test Mode thật.** Đây là quy trình kiểm tra tách biệt. Không dùng ứng dụng ngân hàng chuyển tiền vào QR.

1. Bật [Test Mode](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/cau-hinh) trên SePay, tạo tài khoản mô phỏng và lấy token trong Cấu hình công ty → API Access. Chọn `PAYMENT_MODE=test` và database thử riêng, chạy migration. Đặt `PAYMENT_TEST_BANK_CODE` trùng chính xác `gateway` của webhook và `bank_brand_name` của lịch sử, ví dụ `Vietcombank`. Điền `PAYMENT_TEST_ACCOUNT_NUMBER` dạng chuỗi giữ số 0 đầu và `PAYMENT_TEST_ACCOUNT_NAME`.
2. Cấp `PAYMENT_TEST_API_TOKEN` cho [API lịch sử sandbox](https://developer.sepay.vn/vi/sepay-api/v2/sandbox) và `PAYMENT_TEST_WEBHOOK_SECRET` riêng cho [HMAC](https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc). Giữ cả hai trong môi trường hoặc kho bí mật. Chỉ khi triển khai thật mới chọn `production` và cấp đủ năm biến với tiền tố `PAYMENT_PRODUCTION_`. Tách cấu hình nhận diện mã và webhook của hai môi trường.
3. Đặt tiền tố đúng hai ký tự (mặc định `DH`) khớp `PAYMENT_CODE_PREFIX`, hậu tố chữ và số, tối thiểu và tối đa đều bằng 5. [Tạo webhook](https://developer.sepay.vn/vi/sepay-webhooks/tao-webhook) nhận tiền vào đúng tài khoản, JSON, HMAC-SHA256, gửi POST đến URL HTTPS công khai của BFF tại `/api/payments/webhooks/sepay`. Bỏ lọc tiền tố và cho phép giao dịch thiếu mã. Giữ nguyên byte body qua proxy. Khởi động lại dịch vụ sau khi đổi cấu hình.
4. Dùng ví dụ `CreatePayment`, [mô phỏng](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/mo-phong-giao-dich) hai lần tiền vào đúng số tiền, lần đầu có mã vừa tạo, lần sau chỉ có lời nhắn. Ghi thời gian, mã tham chiếu, HTTP 200 và `{"success":true}` từ lịch sử webhook. Kiểm tra qua `GetPayment`, API giao dịch và Kafka. Mong đợi một `MATCHED`, một `MISSING_CODE` cần đối soát, một `succeeded` và một `reconciliation-required`.
5. Chạy đồng bộ thủ công bao trùm hai lần chuyển. So sánh `referenceCode` và `reference_number` cùng tài khoản, số tiền, giờ ngân hàng với [lịch sử v2](https://developer.sepay.vn/vi/sepay-api/v2/giao-dich/danh-sach). ID số của webhook và UUID lịch sử khác nhau. Kiểm tra vẫn đúng hai `transactionId` và không thêm sự kiện nghiệp vụ. Lưu bằng chứng đã che thông tin tài khoản và bí mật. Tắt webhook thử khi hoàn tất.

### Giới hạn khi đối chiếu hai nguồn

Trong từng nguồn, Payment nhận diện bản gửi lại theo ID giao dịch của nhà cung cấp. Giữa webhook và lịch sử, Payment ghép một đối một khi cùng nhà cung cấp và môi trường, ngân hàng, số tài khoản, số tiền, giây ghi nhận tại ngân hàng và nội dung chính xác. Nếu cả hai nguồn đều có mã tham chiếu, hai mã phải trùng sau khi bỏ khoảng trắng hai đầu.

Sai khác nội dung hoặc lệch sang giây khác có thể khiến hai bản ghi không ghép được. Khi mã tham chiếu bị thiếu hoặc dùng lại, các trường còn lại trùng nhau cũng chưa đủ để chứng minh đó là cùng một lần chuyển. Đối chiếu sao kê và ID của từng nguồn nếu có nghi vấn. Nếu webhook báo mã mâu thuẫn sau khi lịch sử đã xác nhận thành công, Payment giữ `SUCCEEDED` và đưa giao dịch vào hàng đợi đối soát với lý do `CONFLICTING_CODE`. Payment phát một sự kiện yêu cầu đối soát cho giao dịch đó. Sau khi kiểm tra sao kê, người có quyền dùng thao tác `resolve` để ghi nhận kết quả. Không thể ghép lại khoản tiền đã sử dụng.

## API đối soát và xử lý sự cố

Gọi BFF với `Authorization: Bearer <access JWT>` và JSON. Với vai trò đã tồn tại, cấp đúng quyền qua quản lý vai trò rồi lấy JWT mới. Người xử lý lấy từ JWT. Quyền **Xem** cần `payment.read` và quyền trang tương ứng, kể cả khi gọi trực tiếp API. Mọi thao tác ghi cần thêm quyền thao tác.

- **Yêu cầu thanh toán** dùng `UI:dashboard/payments`. Tạo gồm tạo yêu cầu, cấp lại QR và ghi nhận tiền mặt. Sửa gồm hủy yêu cầu và hủy phiếu thu.
- **Giao dịch nhận tiền** dùng `UI:dashboard/transactions`, bao gồm báo cáo thực thu. Sửa gồm đối soát và đồng bộ. Ghép giao dịch vào yêu cầu cần thêm quyền xem yêu cầu.
- Khi tách quyền, quản trị viên hệ thống đã có quyền xem thanh toán giữ quyền xem cả hai trang. Với vai trò tùy chỉnh, cấp Xem giao dịch riêng nếu cần. Các quyền thao tác đã lưu được giữ nguyên.

| Quyền               | Đường dẫn dưới `/api/payments`                                     | Dữ liệu                                                                             |
| ------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Xem                 | `GET /`                                                            | Danh sách yêu cầu thanh toán                                                        |
| Xem                 | `GET /{paymentId}`                                                 | Yêu cầu và trạng thái                                                               |
| Xem                 | `GET /{paymentId}/activity`                                        | Lịch sử yêu cầu, kèm giao dịch nếu có quyền xem giao dịch                                         |
| Xem                 | `GET /{paymentId}/qr`                                              | Tải mã QR của yêu cầu đang chờ thanh toán                                           |
| Xem                 | `GET /transactions?status=RECONCILIATION_REQUIRED&page=1&limit=20` | Hàng đợi và lý do. Bỏ bộ lọc để xem cả giao dịch đã xử lý                           |
| Xem                 | `GET /transactions/{transactionId}`                                | Chi tiết và `reconciliation` gồm người, thời gian, thao tác và lý do                |
| `payment.reconcile` | `POST /transactions/{transactionId}/confirm`                       | `{"paymentId":"<UUID>","reason":"Đã khớp sao kê"}`                                  |
| `payment.reconcile` | `POST /transactions/{transactionId}/resolve`                       | `{"reason":"Đã hoàn trả ngoài hệ thống"}`. Đóng đối soát, không xác nhận thanh toán |
| `payment.sync`      | `POST /transactions/sync`                                          | `{"from":"2026-01-05T09:00:00+07:00","to":"2026-01-05T10:00:00+07:00"}`             |

- **Webhook 401**. Kiểm tra giờ máy và secret đúng môi trường. `X-SePay-Timestamp` là giây Unix lúc ký, lệch tối đa 300 giây. `X-SePay-Signature` là `sha256=` kèm HMAC-SHA256 dạng hex trên timestamp gốc, dấu chấm và byte body gốc.
- **Webhook đã nhận nhưng yêu cầu vẫn chờ**. Kiểm tra chiều tiền vào, ngân hàng, tài khoản và hàng đợi. Đối chiếu giờ ngân hàng với `expiresAt`, quy đổi UTC+7 nếu thiếu múi giờ. Chấp nhận đúng giây hết hạn. Giao dịch thiếu, thừa hoặc không có đúng một mã hợp lệ được giữ riêng, không cộng dồn.
- **Mất webhook hoặc lỗi lịch sử**. Kiểm tra API Token, giới hạn API và log `Payment history sync failed`. Thiếu tham chiếu ngân hàng có thể gây lỗi tạm thời khi lịch sử chưa nhận diện được giao dịch. Đồng bộ tự động bắt đầu từ lúc kích hoạt, chỉ lưu tiến độ sau khi đọc hết các trang và tiếp tục từ mốc đó sau khi khởi động lại. Chạy lại khoảng có múi giờ rõ ràng để lấy giao dịch cũ. Đồng bộ thủ công giữ nguyên tiến độ tự động. BFF dành tối đa 120 giây cho mỗi lần đồng bộ thủ công. Nếu hết thời gian, chia nhỏ khoảng cần tra cứu và chạy lại. Các giao dịch đã ghi được giữ nguyên.
- **Xác nhận trả 409**. Đọc lại cả hai bản ghi. Chỉ ghép khoản thực nhận chưa dùng, đúng số tiền với yêu cầu đang chờ còn hạn. Nếu webhook thắng khi xác nhận đồng thời, giữ giao dịch còn lại để đối soát.

## Đối chiếu đơn đặt tour

Booking chuẩn hóa UUID của đơn trước khi gửi sang Payment. Khi hủy đơn qua `POST /bookings/:id/cancel`, màn hình gửi `expectedPaidVnd` bằng số tiền đã hiển thị cho nhân viên có quyền xem thanh toán. BFF từ chối trường này với HTTP 403 nếu thiếu quyền. Nếu bỏ qua trường này, chỉ hủy được đơn chưa thu tiền. Booking kiểm tra lại số đã thu tại Payment trước khi hủy. Khi số tiền thay đổi, API trả HTTP 409 để nhân viên xem lại đơn.

Khi hủy đơn, hết hạn giữ chỗ hoặc thay đổi giới hạn thu, Booking lưu yêu cầu điều chỉnh QR vào `booking_payment_revisions` cùng giao dịch với thay đổi đơn. Sau khi lưu thành công, Booking gửi các điều chỉnh theo thứ tự của từng đơn. Nếu Payment tạm lỗi, tác vụ kiểm tra hạn giữ chỗ sẽ gửi lại với cùng `processId`. Trong lúc chờ, QR cũ có thể chưa cập nhật trạng thái tại Payment và Booking chặn tạo khoản thu hoặc cấp lại QR cho đơn đó.

## Kafka

Mở Kafbat UI local tại http://127.0.0.1:8080, chọn topic và lọc theo khóa trong bảng. [Contract sự kiện](../../libs/interfaces/src/lib/kafka/payment-events.dto.ts) và [quy ước Kafka](../../../documents/adr/0006-kafka-messaging.md) mô tả dữ liệu cho bên nhận.

| Topic                                      | Khóa            | Dữ liệu đặc trưng                                               |
| ------------------------------------------ | --------------- | --------------------------------------------------------------- |
| `payment.event.succeeded.v1`               | `paymentId`     | `SUCCEEDED` và `transactionId` đã dùng                          |
| `payment.event.expired.v1`                 | `paymentId`     | `EXPIRED`                                                       |
| `payment.event.cancelled.v1`               | `paymentId`     | `CANCELLED` với `CALLER_REQUEST` hoặc `COLLECTION_PAID`         |
| `payment.event.cancelled.v2`               | `paymentId`     | `CANCELLED` do thay đổi đơn, đổi phương thức hoặc hủy phiếu thu |
| `payment.event.reconciliation-required.v1` | `transactionId` | ID nhà cung cấp, tiền, lý do, `paymentId` nếu tìm thấy          |
| `payment.event.reconciled.v1`              | `transactionId` | `RESOLVED` hoặc `CONFIRMED` kèm `paymentId` khi ghép            |

Ba sự kiện trạng thái có `paymentId`, `referenceId`, `collectionId`, `amount`, `currency`, `status` và `statusVersion`. Với mỗi `paymentId`, chỉ áp dụng phiên bản lớn hơn phiên bản đã xử lý. Ví dụ, đọc `SUCCEEDED` phiên bản 3 trước `EXPIRED` phiên bản 2 thì giữ thành công. Hủy mã thay thế không hủy khoản đã thu theo mã cũ.

Mỗi lần hủy chỉ phát một sự kiện. Hai lý do cũ tiếp tục dùng `v1`. Các lý do `SWITCH_TO_CASH`, `HOLD_SHORTENED`, `BOOKING_TOTAL_INCREASED`, `BOOKING_TOTAL_REDUCED`, `BOOKING_CANCELLED` và `CASH_VOIDED` dùng `v2`. Riêng `CASH_VOIDED` phải kèm `transactionId` của phiếu đã hủy. Trường `version` trong metadata khớp với phiên bản topic.

Chạy `npm run booking:migrate` và `npm run kafka:init` trước khi bật consumer Booking. Booking nhận `succeeded.v1` và `cancelled.v2`, chỉ áp dụng hủy phiếu cho lý do `CASH_VOIDED`. Booking lưu `messageId` cùng giao dịch ghi nhận khoản thu hoặc hủy phiếu, đồng thời kiểm tra khóa khoản thu và phiên bản trạng thái. Dùng `processId` để nối log. Nếu tra cứu đã thành công nhưng chưa có sự kiện, kiểm tra `KAFKA_ENABLED`, broker, topic và kết nối producer. Outbox gửi lại sau khi phục hồi với cùng `messageId` dù offset có thể đổi. Tránh tạo khoản thu mới để thử lại việc gửi.

## Đối chiếu nghiệm thu local

Các số theo [28 tiêu chí của spec](../../../documents/specs/online-payment.md#tiêu-chí-nghiệm-thu). Cột kiểm tra ghi phần tên giữa `tests/payment-` và `.spec.ts`. Lượt chạy Jest local ngày 15/12/2026 với PostgreSQL và Kafka thật đã qua toàn bộ các bộ kiểm thử Payment có trong lượt chạy. Test Mode thật còn chờ thực hiện các bước riêng ở trên.

| #   | Kiểm tra                                                        | Đối chiếu kết quả                                                                                                        |
| --- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | `grpc`                                                          | Tạo và đọc lại QR độc lập với Booking, kể cả sau khởi động lại                                                           |
| 2   | `webhook`, `events`                                             | Thông báo ký đúng, gRPC thành công và Kafka có đúng giao dịch                                                            |
| 3   | `grpc`, `receive`, `transfer`                                   | Cùng contract tạo và đọc cho tài khoản giả và cấu hình test                                                              |
| 4   | `grpc`, `receive`                                               | Cọc 3 triệu đã thu, 7 triệu còn chờ, hai mã riêng cùng tài khoản                                                         |
| 5   | `grpc`, `late-notification`                                     | Mặc định 15 phút. Hạn 20 phút, tiền phút 19 báo phút 21 được nhận                                                        |
| 6   | `expiry`, `cancellation`                                        | Cấp mã mới sau hạn, giữ tiền trễ hoặc tiền sau hủy để đối soát                                                           |
| 7   | `reconciliation-required`                                       | 3, 6 và hai khoản 2,5 triệu tách riêng. Hai khoản 5 triệu chỉ thành công một lần                                         |
| 8   | `reconciliation-required`                                       | Thiếu hoặc sai mã không tự ghép theo số tiền                                                                             |
| 9   | `idempotency`                                                   | Thử lại sau khi bỏ qua phản hồi giữ nguyên kết quả. Đổi dữ liệu bị từ chối                                               |
| 10  | `sync`, `webhook`                                               | Đồng bộ bù, hai nguồn đến theo hai thứ tự, đồng thời hoặc gửi lặp không nhân đôi kết quả                                 |
| 11  | `read`                                                          | Nhận đủ 5 triệu sau khoản 2 triệu, khoản thiếu vẫn trong hàng đợi                                                        |
| 12  | `cancellation`                                                  | Tiền về trước khi hủy nhưng báo sau vẫn phải đối soát                                                                    |
| 13  | `read`, `manual`                                                | Ghép hoặc đóng giao dịch và đọc lại người xử lý, lý do, thời điểm                                                        |
| 14  | `events`, `expiry`, `cancellation`, `manual`, `outbox-recovery` | Đủ năm topic, mất kết nối vẫn tra cứu được, gửi lại cùng ID, rollback không phát                                         |
| 15  | `grpc`, `transfer`, `reconciliation-required`                   | Mã mặc định bảy ký tự, xử lý va chạm đồng thời và chữ thường                                                             |
| 16  | `transfer`, `receive`, `webhook`                                | Chọn đúng cấu hình, chặn mô phỏng ngoài mock, từ chối chữ ký sai hoặc thiếu                                              |
| 17  | `sync`                                                          | Khởi động lại tiếp tục từ mốc cũ, chạy lại khoảng không nhân bản                                                         |
| 18  | `manual`, `sync`, `webhook`                                     | Tách quyền, chặn ghép sai điều kiện, xác nhận đồng thời với webhook chỉ thu một lần                                      |
| 19  | `read`                                                          | Nhận đủ 5 triệu sau khoản 6 triệu, khoản thừa vẫn trong hàng đợi                                                         |
| 20  | `late-notification`                                             | Quan sát `expired` bản 2 và `succeeded` bản 3. Dù đọc ngược, bản lớn nhất vẫn thành công. Chưa tích hợp consumer Booking |
| 21  | `idempotency`, `grpc`, `transfer`                               | Tạo đồng thời giữ mã và hạn. Thông tin nhập tay khớp tham số QR                                                          |
| 22  | `late-notification`                                             | Mã mới thắng trước hoặc hai mã cùng tới chỉ có một xác nhận                                                              |
| 23  | `late-notification`                                             | Mã cũ thắng, mã mới bị hủy với `COLLECTION_PAID`, tiền đến sau cần đối soát                                              |
| 24  | `idempotency`, `cancellation`                                   | Chặn đổi số tiền cùng khoản, giữ lịch sử 3 triệu khi tạo khoản 4 triệu                                                   |
| 25  | `expiry`, `webhook`                                             | Nhận lúc 03:14:59 và 03:15:00 UTC, đối soát lúc 03:15:01 UTC                                                             |
| 26  | `reconciliation-required`                                       | Nhận mã trong lời nhắn, chặn nhiều mã, thừa ký tự hoặc mâu thuẫn                                                         |
| 27  | `sync`                                                          | Tự động bỏ qua trước kích hoạt, đồng bộ thủ công có quyền lấy được                                                       |
| 28  | Hướng dẫn này                                                   | Cấu hình, gRPC, BFF, Kafka, xử lý sự cố và quy trình thử SePay                                                           |
