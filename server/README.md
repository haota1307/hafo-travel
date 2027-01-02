# Backend

Chạy các lệnh dưới đây từ thư mục `server`. [Bản đồ hệ thống](../documents/README.md) · [Quy ước phát triển backend](../documents/backend.md)

## Cấu hình và chạy

Dùng Node.js theo `engines` trong [package.json](package.json) và npm đi kèm.

1. Chạy `npm ci`.
2. Tạo `server/.env` từ [.env.example](.env.example). Điền thông tin kết nối và hai khóa JWT theo phần [khởi tạo tài khoản](#khởi-tạo-tài-khoản).
3. Chạy `docker compose -f docker-compose.provider.yaml up -d` để bật MongoDB 9.0.4, Redis 8.10.3, PostgreSQL 18 có pgvector, pgAdmin 9.19.0 và Kafka. MongoDB local khởi tạo replica set `rs0` có xác thực. Bốn dịch vụ đầu lưu dữ liệu trong `docker/docker_data`, với các thư mục `mongodb-9`, `redis-8`, `postgresql-18` và `pgadmin-9`. Kafka dùng volume riêng. Các cổng mặc định cần còn trống.
4. Chạy `npm run notification:migrate`, `npm run booking:migrate`, `npm run ai-agent:migrate` và `npm run kafka:init` để chuẩn bị PostgreSQL và Kafka. Với database Identity mới, khởi tạo tài khoản theo hướng dẫn bên dưới.
5. Chạy `npm run dev-lite` để bật BFF, Identity, Booking, Notification, Audit, Media và AI Agent.

Notification dùng PostgreSQL riêng qua `NOTIFICATION_POSTGRES_DATABASE` (mặc định `notification`). Migration đầu tiên ghi mốc bật thông báo. Các sự kiện phát sinh trước mốc này bị bỏ qua khi đọc Kafka. Bật `KAFKA_ENABLED=true` cho Booking và Notification. Lệnh `notification.command.create-in-app.v1` dùng nhóm `notification`, có DLT và replay riêng.

Để chạy `apps/bff/tests/notification-http.spec.ts`, đặt `BOOKING_TEST_DATABASE_URL` cho tài khoản PostgreSQL thử nghiệm có quyền tạo database và `NOTIFICATION_TEST_KAFKA_BROKERS` trỏ đến broker thử nghiệm riêng. Suite dùng tên topic và nhóm thật, cần chạy tuần tự trên broker này.

Từ thư mục `server`, dùng `npx nx serve booking` để chạy riêng Booking hoặc `npm run dev` để chạy cả tám app. Booking kết nối PostgreSQL bằng `TYPEORM_HOST`, `TYPEORM_PORT`, `TYPEORM_USERNAME`, `TYPEORM_PASSWORD` và `BOOKING_POSTGRES_DATABASE`. Migration có thể chạy lại. Nếu database chưa tồn tại, tài khoản chạy migration cần quyền tạo database. BFF và Identity dùng Redis/MongoDB theo cấu hình bên trên. Audit và Media cần MongoDB.

Các app dùng chung `server/.env`. Identity, Audit và Media chọn database riêng qua `<APP>_MONGODB_DB_NAME`. Từ thư mục `server`, có thể chạy bundle đã build bằng `node dist/apps/booking/main.js`.

Swagger theo cấu hình mẫu: http://localhost:3300/api/docs.

Compose mặc định dùng project `backend-provider`. MongoDB dùng cổng 27017, Redis 6379, PostgreSQL 5432, pgAdmin 5050 và Kafka 9092. Kafbat UI chỉ dùng cổng 8080 khi được bật riêng.

Next kết nối qua `API_URL`, mặc định local là `http://localhost:3300/api`. BFF gọi Identity qua `IDENTITY_SERVICE_HOST` và `IDENTITY_SERVICE_PORT`. Giới hạn các cổng gRPC trong mạng nội bộ.

## Trợ lý du lịch

Đặt `OPENAI_API_KEY` trong môi trường server. Cấu hình model, giới hạn mỗi lượt, số lượt mỗi phút và chu kỳ đồng bộ theo [mẫu môi trường](.env.example). Khi thiếu khóa, chat báo chưa có kết quả và dừng đồng bộ. Giỏ hàng và đặt tour vẫn hoạt động qua Booking.

AI Agent dùng kết nối `TYPEORM_*` với `AI_AGENT_POSTGRES_DATABASE` riêng, mặc định là `ai_agent`. Nếu đang dùng PostgreSQL 18 cũ, chuẩn bị pgvector trên máy chủ trước khi chạy migration. Compose đã ghim image PostgreSQL 18 có pgvector. Migration cần quyền tạo extension `vector`. Hãy chạy cả migration Booking cho giỏ tài khoản.

AI Agent nhận sự kiện nội dung công khai từ Booking và Identity qua Kafka. Khi bật đối chiếu định kỳ, dịch vụ đọc lại cả hai ngôn ngữ lúc khởi động và sau mỗi 24 giờ theo mặc định. Đặt `AI_AGENT_SYNC_SECONDS=0` để tắt đối chiếu định kỳ. Đồng bộ qua Kafka và thao tác thủ công vẫn hoạt động. Model embedding cần hỗ trợ 512 chiều. Đổi model sẽ tạo lại embedding khi đồng bộ. Mỗi lượt chat giới hạn bốn cặp tin gần nhất, bốn đoạn nguồn, ba gợi ý và số lần gọi công cụ do server cấu hình. Dịch vụ ước lượng đầu vào bằng tokenizer, dự trù đầu ra và ghi số token thực tế vào `token_usage`. Dùng `cl100k_base` cho model embedding và các model tương ứng, mặc định `o200k_base` cho các model chat mới. Riêng `gpt-6-luna` dùng `reasoning.effort=none` để giảm thời gian trả lời trong giới hạn 600 token đầu ra.

`AI_AGENT_TURN_TIMEOUT_MS` mặc định 30000, `AI_AGENT_OPENAI_TIMEOUT_MS` mặc định 15000. Lượt chat dùng chung hạn mức `AI_AGENT_MAX_TOKENS`, `AI_AGENT_MAX_OUTPUT_TOKENS` giới hạn từng lần sinh câu trả lời và `AI_AGENT_MAX_TOOL_CALLS` giới hạn số lần thực thi công cụ. Redis dùng `REDIS_HOST` và `REDIS_PORT` hiện có. Khi Redis gián đoạn, AI Agent vẫn tra cứu trực tiếp. Log `assistant.turn` chứa số lần gọi, thời gian, token, trạng thái kết thúc và chi phí USD ước tính theo [giá OpenAI](https://developers.openai.com/api/docs/pricing) cho các model đã biết. Model chưa có đơn giá trả về `null` cho chi phí.

Hai endpoint POST `/public/assistant/messages` và `/account/assistant/messages` hỗ trợ `Accept: text/event-stream`. Mỗi sự kiện chứa trạng thái công cụ `stage`, đoạn văn bản `delta`, kết quả hoàn chỉnh `result` hoặc cờ `error`. Ngắt kết nối để hủy lượt đang chạy. Client chỉ lưu `result`. Khi không yêu cầu luồng sự kiện, BFF vẫn trả JSON như trước.

Booking trả lịch trình công khai và đánh giá tổng hợp qua `GetTourProfiles`. Khi tìm theo sở thích, trợ lý đối chiếu từ khóa hoạt động trên tối đa 12 kết quả đầu hoặc 3 báo giá đoàn. Khi so sánh các thẻ đã chọn, cùng RPC nhận cả mã chuyến và số khách để kiểm tra giá và chỗ một lần cho cả bảng. Không có thao tác ghi giỏ trong RPC này.

Trong **Cài đặt website → Trợ lý AI**, chỉnh giới hạn tin nhắn cho khách và tài khoản. Redis lưu số lượt theo phiên, IP hoặc tài khoản. Ngưỡng ngày tính theo giờ Việt Nam (UTC+7).

Cấu hình `TURNSTILE_SECRET_KEY` ở BFF và `NEXT_PUBLIC_TURNSTILE_SITE_KEY` trước khi build client, dùng cùng widget Cloudflare Turnstile cho tên miền website. Khách đạt ngưỡng ngày xác minh cho phiên và IP trong 15 phút. Khi chưa cấu hình khóa bí mật, sau ngưỡng chỉ cho gửi một tin mỗi phút theo phiên hoặc IP đã chạm ngưỡng. Hạn mức mỗi phút và giới hạn gửi đồng thời vẫn áp dụng.

Để chạy `apps/bff/tests/assistant-http.spec.ts`, trỏ `AI_AGENT_TEST_DATABASE_URL` tới PostgreSQL thử có pgvector và quyền tạo schema. Suite mô phỏng OpenAI, Booking và Identity. Hai suite `public-booking-selection-http` và `customer-booking-create-http` dùng `BOOKING_TEST_DATABASE_URL` cùng Booking thật trên dữ liệu thử.

Đặt `AI_AGENT_TEST_REDIS_PORT` tới Redis riêng trên localhost để kiểm tra tái sử dụng cache. Để trống để kiểm tra khi cache kiến thức không khả dụng, bộ đếm vẫn cần Redis local cổng 6379 với tiền tố riêng cho từng ca. Đo năm tình huống cố định với `ASSISTANT_BENCHMARK=mock` hoặc `live` rồi chạy `node --experimental-vm-modules node_modules/jest/bin/jest.js --config apps/bff/jest.config.cts --runInBand assistant-http -t "benchmarks five"`. Chế độ `live` cần `OPENAI_API_KEY` và có tính phí. Truyền `AI_AGENT_MODEL` để chọn đúng model đang vận hành. Booking và Identity dùng dữ liệu giả trong cả hai chế độ. Xem [kết quả đo](../documents/specs/ai-agent.md#kết-quả-đo-trên-dữ-liệu-thử).

### Kho tri thức

Chạy `npm run ai-agent:migrate` từ `server/` trước khi cập nhật dịch vụ. Nếu Identity đã có vai trò `administrator`, chạy `node tools/knowledge-access.cjs migrate` để bổ sung quyền. Seed mới đã có các quyền này. Phiên đang mở cần access JWT mới. Với vai trò khác, cấp quyền qua hàng **Kho tri thức** trong Dashboard → Phân quyền.

Tại `/{locale}/dashboard/knowledge`, nhập văn bản trực tiếp hoặc trích văn bản từ PDF có lớp chữ, DOCX, Markdown. Mỗi tệp tối đa 5 MiB, PDF tối đa 100 trang và mỗi tài liệu tối đa 60.000 ký tự. Trình duyệt chỉ gửi văn bản, tiêu đề và ngôn ngữ cho BFF. Không đưa dữ liệu mật vào tài liệu. Sau khi người có quyền sửa xác nhận **Bật tư vấn**, AI Agent dùng dịch vụ embedding và có thể chuyển đoạn liên quan cho mô hình trả lời khách. Lưu bản sửa sẽ tắt tư vấn cho tới khi bật lại. Tắt hoặc xóa chặn lượt truy xuất mới, không xóa nội dung trong lịch sử hội thoại.

**Nguồn tự động** cho phép đồng bộ lại từng nguồn từ Booking hoặc Identity. **Kiểm tra truy xuất** dùng một lần tạo embedding cho câu hỏi và hiển thị tối đa bốn đoạn phù hợp sau khi xác minh lại nguồn. Điểm hiển thị là độ tương đồng cosine. Thứ tự kết quả còn tính mức khớp từ khóa. Thao tác này không gọi mô hình hội thoại hay ghi vào lịch sử chat.

## Khởi tạo tài khoản

Identity ký JWT bằng HS256 với hai khóa riêng. `AC_TOKEN_KEY` dùng để ký access JWT và được cấp cho BFF để xác minh audience `bff`. Chỉ Identity cần `RF_TOKEN_KEY` để ký và xác minh refresh JWT có audience `identity-refresh` và `tokenUse=refresh`.

Access JWT chứa vai trò và quyền hiệu lực tại thời điểm cấp. BFF phân quyền từ JWT, với hạn tối đa 5 phút theo `AUTH_ACCESS_TTL_SECONDS`. Triển khai BFF và Identity cùng bản phát hành khi chuyển sang cơ chế này. Phiên refresh còn hạn có thể cấp JWT mới khi người dùng quay lại.

Khi chạy local, đặt hai giá trị khác nhau trong `server/.env`. Sinh độc lập mỗi khóa từ ít nhất 32 byte ngẫu nhiên cho từng môi trường. Có thể chạy `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` hai lần. Khi chuyển từ khóa dùng chung, có thể giữ giá trị cũ cho `AC_TOKEN_KEY` và sinh mới `RF_TOKEN_KEY`. Access JWT đã cấp còn hiệu lực đến hạn. Người dùng có refresh JWT ký bằng khóa cũ cần đăng nhập lại khi gia hạn phiên.

Chạy công cụ từ `server` bằng Node trong phiên bản dự án. Hai biến `MONGODB_URL` và `IDENTITY_MONGODB_DB_NAME` chọn database đích. Truyền mật khẩu qua môi trường riêng của process hoặc secret manager. Bỏ biến mật khẩu sau khi chạy.

1. Chạy `node tools/auth-storage.cjs migrate` trước khi khởi động phiên bản mới. Migration tạo collection phiên, các index tra cứu token, thu hồi theo `profileId`, TTL và index bảo đảm một tài khoản bootstrap. Có thể chạy lại. Nếu có xung đột index hoặc email trùng, công cụ dừng để người vận hành đối chiếu dữ liệu.
2. Trên DB mới, chạy `npx nx run identity:seed` để tạo role administrator. Với DB đang sử dụng, kiểm tra role đã tồn tại trước khi seed.
3. Để tạo tài khoản quản trị đầu tiên, đặt `ADMIN_ACCOUNT` (email), `ADMIN_PASSWORD`, `ADMIN_FULL_NAME` rồi chạy `node tools/provision-credentials.cjs administrator`. Email phải chưa thuộc hồ sơ khác. Lần chạy lại cùng tài khoản giữ nguyên mật khẩu.
4. Để cấp mật khẩu lần đầu cho hồ sơ có sẵn, đặt `AUTH_PROFILE_ID` bằng MongoDB `_id` và `AUTH_PROFILE_PASSWORD`, chạy `node tools/provision-credentials.cjs profile`. Công cụ giữ nguyên role và mật khẩu đã cấp. Hồ sơ cần có email hợp lệ, `userId` và đúng một role tồn tại. Mật khẩu mới cho cả quản trị viên và người dùng cần ít nhất 8 ký tự và tối đa 1.024 byte UTF-8.

Với cơ sở dữ liệu Identity đã có tài khoản, chạy `node tools/account-names.cjs migrate` từ thư mục `server` để điền `fullName` từ họ và tên cũ. Công cụ dùng cấu hình `MONGODB_URL` và `IDENTITY_MONGODB_DB_NAME` hiện có, giữ nguyên các tên đã được chuyển đổi hoặc nhập mới và có thể chạy lại. Ứng dụng vẫn đọc được hồ sơ cũ trước khi chạy lệnh.

## Dịch vụ và cấu hình tùy chọn

### Kafka local

Compose chờ broker sẵn sàng rồi chạy Kafka Init. Kafka Init kết thúc với mã 0 khi thành công. Để kiểm tra kết quả và bật giao diện quản trị khi cần, chạy từ `server` như sau.

```sh
docker compose -f docker-compose.provider.yaml up -d kafbat-ui
docker compose -f docker-compose.provider.yaml logs kafka-init
```

Máy phát triển kết nối broker qua `127.0.0.1:9092` và mở Kafbat UI tại http://127.0.0.1:8080. Container trên mạng `backend-nw` dùng `kafka:29092`. Hai cổng công bố chỉ lắng nghe trên loopback. Broker dùng KRaft và lưu dữ liệu vào volume Docker `kafka-4` của Compose project để Kafka có thể đổi tên các thư mục partition trên Docker Desktop.

Kafka Init tạo các topic minh họa trong [danh sách topic](tools/kafka-example-topics.json), kèm `<topic>.<group>.dlt` và `<topic>.<group>.replay` cho từng nhóm khai báo. Chạy lại bằng `docker compose -f docker-compose.provider.yaml run --rm kafka-init` hoặc `npm run kafka:init` sau khi cài dependency backend. Lệnh npm mặc định kết nối `127.0.0.1:9092` và đọc danh sách broker phân tách bằng dấu phẩy từ `KAFKA_INIT_BROKERS` nếu được cấu hình.

Mặc định mỗi topic có 3 partition, 1 replica, `min.insync.replicas=1` và `cleanup.policy=delete`. Topic DLT lưu 30 ngày. Topic lệnh, sự kiện và replay lưu 7 ngày. Có thể đặt `KAFKA_TOPIC_OVERRIDES` trong `server/.env` hoặc môi trường process. Ví dụ đặt 4 partition và lưu 1 ngày cho một topic mới.

```dotenv
KAFKA_TOPIC_OVERRIDES='{"payment.event.capture-result.v1":{"numPartitions":4,"retention.ms":86400000}}'
```

Các trường có thể ghi đè gồm `numPartitions`, `replicationFactor`, `min.insync.replicas`, `cleanup.policy` và `retention.ms`. Khi chạy lại, Init chỉ tạo topic còn thiếu và in cảnh báo nếu cấu hình của topic hiện có khác khai báo.

Trên môi trường Kafka local mới, chạy các lệnh sau để gửi một bản ghi, tái tạo container broker và kiểm tra dữ liệu còn đọc được.

```sh
echo kafka-local-check | docker compose -f docker-compose.provider.yaml exec -T kafka /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server kafka:29092 --topic payment.event.capture-result.v1
docker compose -f docker-compose.provider.yaml up -d --force-recreate --wait kafka
npm run kafka:init
docker compose -f docker-compose.provider.yaml exec -T kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server kafka:29092 --topic payment.event.capture-result.v1 --from-beginning --max-messages 1 --timeout-ms 10000
```

Dừng riêng giao diện bằng `docker compose -f docker-compose.provider.yaml stop kafbat-ui`. Broker vẫn hoạt động. Dùng cùng Compose project ở lần khởi động sau để tiếp tục với volume đã có.

### Kafka với TLS và SASL

Module Kafka dùng các biến Kafka trong [cấu hình mẫu](.env.example). Mỗi service truyền định danh khi đăng ký module. Ví dụ Payment dùng `new KafkaConfiguration({ clientId: 'payment', mode: 'PRODUCER' })` để chỉ gửi thông điệp đến broker yêu cầu TLS và SCRAM-SHA-512.

```dotenv
KAFKA_ENABLED=true
KAFKA_BROKERS=kafka.example.com:9093
KAFKA_MODE=PRODUCER
KAFKA_TLS_ENABLED=true
KAFKA_SASL_MECHANISM=SCRAM-SHA-512
KAFKA_SASL_USERNAME=example-service
```

Cấp `KAFKA_SASL_PASSWORD` qua môi trường của tiến trình hoặc kho bí mật. Chọn `SCRAM-SHA-256`, `SCRAM-SHA-512` hoặc `PLAIN` theo cấu hình broker. `PLAIN` yêu cầu TLS. Với TLS không dùng SASL, để trống cả ba biến `KAFKA_SASL_*`. Nếu broker dùng CA riêng, đặt `KAFKA_TLS_CA` thành nội dung PEM của CA. Cấu hình local trên loopback có thể dùng `KAFKA_TLS_ENABLED=false` và để trống các biến SASL.

### Health check và phục hồi Kafka

Mặc định `KAFKA_REQUIRED=false`. Khi broker gián đoạn, ứng dụng vẫn phục vụ chức năng độc lập. Lệnh gửi trả lỗi cho bên gọi. Thư viện tự kết nối lại và consumer tiếp tục từ offset đã commit. Topic còn thiếu cần được khởi tạo trước khi consumer có thể tham gia nhóm.

Với `KAFKA_REQUIRED=true`, module báo lỗi khi khởi động nếu các kết nối cần thiết chưa sẵn sàng. Sau khi khởi động, `KafkaHealthService.check()` trả `ready: false` nếu chức năng Kafka đang bật bị gián đoạn. Cấu hình sai hoặc broker từ chối TLS và SASL chặn khởi động ở cả hai chế độ.

`check()` trả trạng thái `disabled`, `healthy`, `degraded` hoặc `unhealthy` cùng trạng thái của producer và consumer. Producer hoặc consumer được tắt chủ động mang trạng thái `disabled`. Nếu Kafka là tùy chọn và một phần kết nối còn dùng được, trạng thái tổng là `degraded`. Trường `failures` cho biết loại lỗi kết nối, chẳng hạn `unavailable` hoặc `missing-topic`.

### Thanh toán chuyển khoản

[Hướng dẫn Payment](apps/payment/README.md) có ví dụ gRPC thay Booking, cách chạy `mock`, cấu hình SePay Test Mode, đối soát qua BFF và kiểm tra sự kiện Kafka. Chạy `npm run payment:migrate` trước khi bật Payment bằng `npx nx serve payment`. Lệnh `dev-lite` chưa bật Payment.

### Yêu cầu tư vấn

BFF đếm giới hạn theo IP khách cho các request từ Next. `TRUSTED_NEXT_PROXY_IPS` liệt kê các IP nguồn của Next mà BFF cho phép chuyển tiếp một IP qua `X-Forwarded-For`. Mặc định là `127.0.0.1,::1` cho hai app chạy cùng máy. Khi triển khai tách máy, đặt danh sách theo IP nội bộ thực tế của Next. Với các kết nối khác, BFF đếm theo IP của kết nối trực tiếp.

`POST /api/inquiries` nhận họ tên, ít nhất một trong hai kênh email/SĐT, lời nhắn và slug hành trình tùy chọn. Booking trả mã yêu cầu sau khi ghi thành công. Yêu cầu mới từ khách có trạng thái `new` và chưa phân công. Các route quản trị dưới `/api/inquiries` cung cấp danh sách, chi tiết, thống kê, tạo tay và cập nhật xử lý. Ngày hẹn là ngày theo giờ Việt Nam. [Contract Booking v1](libs/interfaces/src/lib/proto/booking/v1/booking.proto)

Với Identity đã có role `administrator`, chạy `node tools/inquiry-access.cjs migrate` để cấp quyền tư vấn. Quyền mới có hiệu lực ở lần cấp access JWT tiếp theo. Với vai trò tùy chỉnh, bật các ô **Xem**, **Thêm**, **Sửa**, **Xóa** ở hàng **Yêu cầu tư vấn** theo công việc được giao.

### Hành trình và lịch khởi hành

Chạy `npm run booking:migrate` trước khi khởi động Booking với danh mục mới. Migration nhập sáu hành trình hiện có với hai bản VI/EN đã đăng. Lịch khởi hành được nhập từ dashboard.

Để đưa sáu tour demo lên môi trường mới, chạy từ thư mục `server` với cấu hình PostgreSQL của Booking, `MONGODB_URL`, `MEDIA_MONGODB_DB_NAME` và ba biến `MEDIA_CLOUDINARY_*` của tài khoản chứa 48 ảnh đã tải lên.

```sh
npm run booking:migrate
npm run booking:seed-tours
```

[Seed tour](tools/seed-tours.cjs) đọc [nội dung Việt và Anh](apps/booking/migrations/data/tours.json), kiểm tra ảnh trên Cloudinary và đăng ký ảnh còn thiếu trong Media. Seed thêm sáu điểm đến chính còn thiếu vào danh mục và liên kết tour theo tên tiếng Việt hoặc tiếng Anh cho cả bản nháp và bản đã đăng. Seed tạo tour còn thiếu và chuyển ảnh sang Cloudinary khi cả bản nháp lẫn bản đã đăng vẫn khớp dữ liệu mẫu. Có thể chạy lại mà không tải lại ảnh, ghi đè bản sửa hoặc khôi phục tour đã xóa. Seed không sao chép lịch khởi hành, giá bán hay đơn đặt tour từ máy phát triển.

Với Identity đã có role `administrator`, chạy `node tools/booking-access.cjs migrate` để cấp quyền quản lý hành trình, lịch khởi hành, đơn đặt tour và upload ảnh. Quyền mới có hiệu lực trong access JWT tiếp theo. Với vai trò tùy chỉnh, cấp quyền theo các hàng **Hành trình**, **Lịch khởi hành** và **Đơn đặt tour**. Chức năng tải ảnh dùng quyền `media.upload`.

Đơn đặt tour và lịch sử được tạo trống khi chạy `npm run booking:migrate`. API `/bookings` dùng quyền trang `UI:dashboard/bookings`, `booking.get_all` để đọc và `booking.create` để tạo. Chuyến có thể chọn trả qua `/bookings/departures` theo quyền tạo đơn. Booking lưu giá và mốc tuổi trên đơn, khóa chuyến trong giao dịch giữ chỗ và ghi lịch sử cùng kết quả chống trùng.

### Các dịch vụ khác

Để gửi email, điền `RESEND_API_KEY` có quyền gửi và `RESEND_FROM_EMAIL` là địa chỉ gửi trên domain đã xác minh với Resend vào `server/.env`. Chạy riêng app bằng `npx nx serve notification`. Notification giữ gRPC ở cổng `5105` cho thông báo trong ứng dụng. Email đi qua Kafka và yêu cầu cấu hình Resend hợp lệ trước khi nhận lệnh. Xem [vận hành email và kiến thức AI](../documents/kafka-workflows-delivery.md).

Identity ghi thư đăng ký, đặt lại mật khẩu, xác nhận Google và lời mời vào collection `email_outbox`. Tiến trình nền của Identity chuyển thư qua Notification. Có thể theo dõi mục đang chờ qua `nextAttemptAt` và `attempts`. Dữ liệu gửi thất bại được giữ 30 ngày. Thư đã gửi, đã hủy hoặc hết hạn được giữ 7 ngày. [Chính sách Email Outbox](../documents/specs/retry-and-outbox.md)

Đăng ký và khôi phục tài khoản dùng `AUTH_PUBLIC_ORIGIN` để tạo liên kết về client. Chạy `node tools/auth-storage.cjs migrate` để chuẩn bị index và role `client`. Đăng nhập Google dùng `GOOGLE_CLIENT_ID` cùng giá trị với `NEXT_PUBLIC_GOOGLE_CLIENT_ID` của client. [Luồng xác thực](../documents/flows/auth-rbac.md)

Chạy `npm run kafka:init` từ `server` để tạo các topic trong [danh sách topic](tools/kafka-example-topics.json). Đặt `KAFKA_ENABLED=true`, `KAFKA_REQUIRED=false` và `KAFKA_BROKERS=127.0.0.1:9092` trong `.env` cho môi trường local. Chạy Audit bằng `npx nx serve audit`, sau đó khởi động lại Identity. Cổng gRPC nội bộ `5107` chỉ phục vụ truy vấn lịch sử từ BFF.

Identity tự chuyển các mục còn chờ trong `audit_outbox` qua `audit.event.submitted.v1`, giữ mã, thời điểm và dữ liệu gốc. Không cần nhập lại lịch sử. Khi Kafka tắt, thay đổi nghiệp vụ và mục chờ vẫn được lưu cùng giao dịch MongoDB. Bật lại cấu hình và khởi động lại các app nếu đã đổi `.env`. Nếu chỉ mất kết nối, các app tự kết nối lại.

Để kiểm tra, sửa vai trò trên dashboard và mở chi tiết ở `/dashboard/audit-logs`. Đối chiếu `eventId` và `processId` với sự kiện và bản ghi trong `audit_events`. Nguồn chỉ xóa mục khi nhận đúng xác nhận lưu từ `audit.event.receipt.v1`. Theo dõi `nextAttemptAt` và `attempts` trên mục chưa có `failedAt`. Sau 10 lần không nhận được xác nhận có cảnh báo và vẫn thử lại. Mục bị từ chối giữ `failedAt` và `failureCode` (`invalid` hoặc `conflict`) để kiểm tra, không tự gửi lại.

Media mặc định lắng nghe gRPC nội bộ ở cổng `5108` và dùng database `media`. Media hỗ trợ JPEG, PNG, WebP, SVG và ICO. Cài đặt website cho phép dùng ICO ở trường favicon. Để bật upload, điền `MEDIA_CLOUDINARY_CLOUD_NAME`, `MEDIA_CLOUDINARY_API_KEY` và `MEDIA_CLOUDINARY_API_SECRET` trong `server/.env`. Khi thiếu credential, thao tác cần Cloudinary trả `503`. Có thể chạy riêng app bằng `npx nx serve media`. [Luồng upload](../documents/flows/media-upload.md)

## Nâng cấp môi trường đang có dữ liệu

Khi nâng cấp môi trường đang có dữ liệu Identity, đổi tên biến `MONGODB_DB_NAME` thành `IDENTITY_MONGODB_DB_NAME` và giữ giá trị hiện tại. Nếu môi trường cũ dùng mặc định, đặt `IDENTITY_MONGODB_DB_NAME=backend_app` để tiếp tục đọc dữ liệu cũ. Môi trường mới mặc định dùng `identity`.

Nếu đang dùng MongoDB standalone từ Compose cũ, sao lưu dữ liệu trước khi khởi động Compose mới. Compose dùng lại mount `mongodb-9` và khởi tạo replica set sau khi xác thực. Thêm `replicaSet=rs0&directConnection=true` vào `MONGODB_URL` local theo `.env.example`, giữ tên database và thông tin xác thực đã dùng. Nếu volume đang dùng tài khoản quản trị MongoDB riêng, điền tên và mật khẩu đó vào `MONGO_INITDB_ROOT_USERNAME` và `MONGO_INITDB_ROOT_PASSWORD` để Compose kiểm tra trạng thái replica set. Với môi trường triển khai, chuẩn bị replica set theo cấu hình của môi trường, triển khai Audit trước rồi cập nhật BFF và Identity cùng đợt. [Chuyển MongoDB standalone sang replica set](https://www.mongodb.com/docs/manual/tutorial/convert-standalone-to-replica-set/)

PostgreSQL 18 mount volume tại `/var/lib/postgresql`. Các thư mục dữ liệu cũ như `postgres_data` (PostgreSQL 17) được giữ nguyên trong `docker/docker_data`. Nếu cần dữ liệu cũ, thực hiện backup và migration riêng trước khi đổi volume; seed role chỉ chạy lên database mới được chọn rõ. Khi chuyển thư mục dữ liệu đang dùng, dừng container trước khi di chuyển và giữ đúng phiên bản database.

Người xem cần quyền `UI:dashboard/audit-logs` trên trang và `audit.get_all` ở API. Seed mới cấp cả hai quyền cho `administrator`. Với dữ liệu đã có, chạy `node tools/audit-access.cjs migrate` từ `server` để bổ sung hai quyền vào vai trò `administrator` trong MongoDB của môi trường đích.

Seed mới cấp `media.upload` và `media.get_by_id` cho `administrator`. Với DB Identity đang dùng, chạy `node tools/media-access.cjs migrate` từ `server` để bổ sung hai quyền vào role đó. Với role tùy chỉnh, cấp quyền qua API cập nhật role.

Trang **Cài đặt website** lưu nhận diện, liên hệ và SEO trong collection `site_settings` của Identity. `npm run dev-lite` đã chạy các app cần thiết. Seed mới cấp quyền xem và sửa cho `administrator`. Với DB Identity đang dùng, chạy `node tools/site-settings-access.cjs migrate` từ `server` để cấp `UI:dashboard/site-settings`, `site-settings.update` và `media.upload` cho `administrator`. Với vai trò tùy chỉnh, cấp **Xem** và **Sửa** ở hàng **Cài đặt website** theo nhu cầu.

Identity xử lý lần lượt các thao tác ghi liên quan đến cùng một role trong một tiến trình. Triển khai hiện tại dùng một tiến trình Identity nhận các thao tác ghi role và gán role.

### Chuyển đổi và phục hồi Nhật ký hệ thống

1. Ghi lại mã, thời điểm và tác nhân của một mục Identity đang chờ trong môi trường thử. Chạy `npm run booking:migrate`, `npm run payment:migrate` và `npm run kafka:init`. Hai migration tạo bảng `audit_outbox` trống. Giữ nguyên lịch sử riêng của từng đơn.
2. Dừng phiên bản Identity còn ghi qua gRPC trước khi chuyển Audit sang phiên bản chỉ đọc qua gRPC. Bật Kafka cho Audit và bốn nguồn. Khởi động Audit, BFF, Identity, Booking, Payment và Media. Trên dashboard lọc Chưa phân loại và tìm mã xử lý cũ. Đối chiếu một kết quả với thông tin đã lưu.
3. Trong môi trường thử riêng, dừng Audit, tạo thay đổi ở mỗi nguồn rồi xác minh nghiệp vụ đã lưu. Kiểm tra `audit_outbox` ở MongoDB của Identity và Media, PostgreSQL của Booking và Payment. Khởi động lại Audit và nguồn, tra mỗi mã xử lý qua `GET /audit/events`. Đối chiếu từng mã sự kiện duy nhất với thời điểm ban đầu và kiểm tra mục chờ tương ứng đã biến mất.
4. Khi có cảnh báo, kiểm tra kết nối, hai topic, nhóm nhận và thời điểm thử lại (`nextAttemptAt` hoặc `retry_at`). Với `failedAt` hoặc `failed_at`, đối chiếu mã lỗi và mã sự kiện với bản lưu tại Audit. Giữ nguyên bản bị từ chối để điều tra, kiểm tra một thay đổi hợp lệ tiếp theo và tránh đưa nội dung sự kiện vào log.

### Đối chiếu [17 tiêu chí Nhật ký hệ thống](../documents/specs/system-audit-logs.md#tiêu-chí-nghiệm-thu)

Các bộ kiểm thử dưới đây đã chạy theo từng nhóm nghiệp vụ. Tên viết gọn bỏ đuôi `.spec.ts`. Ca danh sách hỗn hợp dùng dữ liệu dựng sẵn trong MongoDB và truy vấn thật qua BFF và gRPC. Kiểm thử dashboard dùng HTML trả về, API giả lập và schema phía client. Chưa thao tác trực tiếp hộp thoại chi tiết trên trình duyệt.

1. `audit-history` đọc đúng 17 mục xen kẽ trên 17 trang, gồm chín hành động cũ và bốn nguồn. `identity-http`, `dashboard-access.test.mjs` và `base.test.mjs` kiểm tra quyền độc lập, VI/EN và giá trị trước/sau.
2. `account-email-outbox-mongo` và `account-invitation-mongo` phân biệt đăng ký, xác minh, mời, gửi lại và chấp nhận.
3. `auth.service` và `account-email-outbox-mongo` kiểm tra phiên, đăng xuất lặp và đổi mật khẩu.
4. `website-content-create-http`, `inquiry-create-http` và `audit-history` phân biệt người sửa, người phụ trách, khách và tài khoản khách hàng.
5. `departure-create-http` và `booking-inquiry-http` đối chiếu bảy thay đổi trong mười chuyến, tạo đơn kèm đóng phiếu và phát lại.
6. `booking-confirm-http` kiểm tra tự hủy do hết hạn khi lệnh bị từ chối. Lịch sử từng đơn vẫn có API riêng.
7. `site-settings-audit` và `website-content-create-http` kiểm tra trường thay đổi, xóa mềm và khôi phục trang.
8. `tour-create-http`, `website-content-create-http` và `audit-history` kiểm tra phiên bản, lưu không đổi, lọc cả hai loại nháp và giữ lần đăng.
9. `media-audit` và `account-email-outbox-mongo` kiểm tra xác nhận ảnh và kết quả cuối của thư sau thử lại.
10. `payment-request-audit` phân biệt yêu cầu hết hạn với yêu cầu thay thế.
11. `payment-sync` và `payment-reconciliation-audit` kiểm tra giao dịch trùng và liên kết đối soát với yêu cầu thanh toán.
12. Các ca theo nguồn kiểm tra dữ liệu nhạy cảm bằng mẫu giả ở những bước có quan sát. Chưa kiểm tra độc lập mọi trường trên cả bốn bước cho từng nguồn.
13. `audit-outbox-mongo`, `media-audit`, `inquiry-create-http` và `payment-audit` kiểm tra hoàn tác ở cả bốn nguồn. Ca tắt Kafka dùng cấu hình ứng dụng.
14. `audit-outbox-mongo` đã chạy với `AUDIT_TEST_RETENTION=true` và mất xác nhận. Các nguồn khác có ca giao nhận riêng, chưa lặp thử nghiệm hết hạn topic trên từng nguồn.
15. `audit-outbox-mongo` chuyển tiếp đúng mã cũ. `audit-history` giữ tên và mã tác nhân thiếu loại. Kiểm tra migration bằng đọc mã, chưa nâng cấp bản sao dữ liệu sản xuất.
16. `audit-outbox-mongo` kiểm tra cảnh báo lần thứ mười, xác nhận sai nguồn hoặc mã, xung đột và xử lý tiếp mục hợp lệ.
17. `audit-history` và `base.test.mjs` kiểm tra lọc kết hợp, tìm kiếm, số lượng theo hành động và sắp xếp đa trang.

## Kiểm tra

[Tích hợp Saga và chạy ví dụ giữ chỗ, thanh toán](libs/saga-orchestration/README.md) trên PostgreSQL và MongoDB bằng `SAGA_TEST_POSTGRES_URL` và `SAGA_TEST_MONGO_URL`.

- `npm run build` build cả tám app.
- `npm run typecheck`: dùng compiler TypeScript 7 để kiểm tra toàn bộ app/library/spec.
- `npm run lint`: kiểm tra lint workspace.
- `npm test` chạy các suite BFF, Identity, Audit, Media, configuration và interceptors. Suite BFF dùng HTTP và gRPC trên localhost với dependency được mock.
- `npx nx run-many -t test`: chạy các test được bổ sung cho dự án mới.

Chạy một suite bằng `npx nx test <project> --runInBand` hoặc kiểm tra lint một project bằng `npx nx lint <project>`.

Các suite BFF dùng dịch vụ dữ liệu thật tự bỏ qua khi thiếu biến kết nối tương ứng. Đặt các biến trong môi trường của process chạy test rồi dùng `npx nx test bff --runInBand`.

| Biến                         | Môi trường thử nghiệm                                                                                                                     |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `OUTBOX_TEST_MONGODB_URL`    | URL MongoDB replica set có quyền tạo và xóa các database UUID cho Email Outbox, lời mời tài khoản và Audit Outbox.                        |
| `KAFKA_TEST_BROKERS`         | Broker Kafka cho suite lời mời tài khoản và Audit Outbox, mặc định `127.0.0.1:9092`. Các suite tạo topic và nhóm nhận riêng.              |
| `AUDIT_TEST_RETENTION`       | Đặt `true` để chạy thêm ca phục hồi sau khi thông điệp hết hạn trong `audit-outbox-mongo.spec.ts`.                                        |
| `IDENTITY_TEST_DATABASE_URL` | URL MongoDB replica set cho suite tạo trang nội dung. Suite dùng database UUID riêng.                                                     |
| `BOOKING_TEST_DATABASE_URL`  | URL PostgreSQL thử nghiệm cho yêu cầu tư vấn, hành trình và lịch khởi hành. Suite tạo schema riêng rồi áp dụng migration trong schema đó. |
| `BOOKING_TEST_REDIS_URL`     | URL Redis thử nghiệm cho các ca giới hạn gửi phiếu tư vấn công khai.                                                                      |

Ca hết hạn đặt thời gian lưu 10 giây trên topic thử và chờ tối đa 330 giây để broker dọn thông điệp. Sau khi khởi động lại Identity và Audit, kiểm tra mục chờ đã được xóa và API trả một mục có đúng `eventId`, `processId` và `occurredAt` ban đầu.

Chạy `npm run booking:migrate` khi chuẩn bị database cho một stack Booking chạy riêng. Các suite BFF phía trên tự tạo và dọn schema hoặc database thử nghiệm của từng lượt chạy.
