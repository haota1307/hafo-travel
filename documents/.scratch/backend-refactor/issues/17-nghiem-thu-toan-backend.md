# 17: Nghiệm thu toàn backend

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Người nghiệm thu có thể xác định phần đã rà, hành vi được bảo toàn và phần chưa kiểm chứng trên bản tích hợp của cả tám app và các thư viện backend.

**Blocked by:** 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Xác nhận đủ 16 ticket trước đã resolved. Đối chiếu kết quả với toàn bộ tiêu chí trong spec, liệt kê phạm vi đã sửa, đã rà và giữ nguyên cho BFF, Identity, Audit, Media, Notification, Booking, Payment, AI Agent và từng thư viện.
- [x] Rà diff tích hợp để phát hiện code dư, xử lý lặp, validator bị bỏ sót, import sai ranh giới và xung đột giữa các phần cùng sửa. Kiểm tra quyền, thứ tự lỗi, HTTP, gRPC, Kafka, schema và mô hình dữ liệu không đổi.
- [x] Đối chiếu các luồng liên app trên bản tích hợp, ưu tiên HTTP và dữ liệu lưu thực tế. Bao gồm tạo đơn, giữ chỗ, điều hành chuyến, thanh toán, hoàn tiền, lịch sử và thông báo. Kiểm tra lại ca cạnh tranh, hoàn tác và gửi lại khi liên quan.
- [x] Xác minh formatter, lint, các bộ test liên quan và build các app bị ảnh hưởng. Ghi kết quả từng nhóm, tách ca thất bại và ca bị bỏ qua do thiếu môi trường thử khỏi các ca đạt.
- [x] Đối chiếu quy ước backend với kết quả thực tế. Tổng hợp riêng lỗi có sẵn và vấn đề kiến trúc ngoài phạm vi kèm điều kiện tái hiện, tác động đã xác minh và phần chưa đủ bằng chứng.

## Phạm vi rà soát

Cả 16 ticket từ 01 đến 16 đều đã `resolved`. Đối chiếu thay đổi so với `main`, gồm cả file mới chưa được Git theo dõi, với [quy ước backend](../../../backend.md).

| App          | Thay đổi và hành vi đối chiếu                                                                                                                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BFF          | Tách mapper lịch sử Audit. Bỏ kiểm tra tổng số khách bằng 0 vì DTO yêu cầu ít nhất một người lớn và các số lượng còn lại không âm. Giữ kiểm tra tour khi chọn chuyến.                                                                                               |
| Identity     | Dùng chung kiểm tra hồ sơ cho tự sửa và quản trị. Tách xử lý quyền cũ và đường dẫn theo ngôn ngữ. Giữ thứ tự lỗi khi gọi RPC trực tiếp, phiên và quyền truy cập.                                                                                                    |
| Audit        | Tách xử lý chuỗi tìm kiếm. Giữ bộ lọc, phân trang và chống ghi trùng khi gửi lại sự kiện.                                                                                                                                                                           |
| Media        | Đặt tên cho điều kiện URL HTTPS và kích thước ảnh Cloudinary. Giữ quy tắc xác nhận ảnh.                                                                                                                                                                             |
| Notification | Dùng chung mẫu giờ tập trung. Service tính hạn lưu, repository cập nhật mốc và xóa thông báo cũ trong cùng giao dịch để chặn phát lại.                                                                                                                              |
| Booking      | Tách quy tắc tour, lịch, tư vấn và điều hành chuyến. Đăng ký riêng service giữ chỗ, thay đổi đơn, đồng bộ thanh toán và đánh giá. Giữ kiểm tra múi giờ tại Booking cho cả tạo đơn và gia hạn. Giữ khóa, cập nhật mốc và ghi hàng đợi nhắc việc trong một giao dịch. |
| Payment      | Dùng chung kiểm tra giờ ngân hàng cho webhook và đồng bộ. Tách điều kiện hạn mức và chứng từ hoàn tiền, trình bày lại SQL. Giữ đối soát, chống trùng, lịch sử và outbox.                                                                                            |
| AI Agent     | Tách nhận diện sở thích, che thông tin liên hệ và kiểm tra xác nhận. Rà truy vấn tài liệu và giỏ hàng trước và sau xác nhận.                                                                                                                                        |

Bảng dưới liệt kê app import trực tiếp từng thư viện trong mã nguồn. Các phụ thuộc qua thư viện khác không được tính thêm.

| Thư viện                | App dùng trực tiếp                                             | Kết quả rà soát                                                                                                 |
| ----------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `audit-delivery`        | Audit, Booking, Identity, Media, Payment                       | Giữ gửi lại cùng mã sự kiện và biên nhận Audit.                                                                 |
| `configuration`         | Cả 8 app                                                       | Bỏ `envNumber`. Kiểm tra cấu hình khi khởi động, giữ giới hạn và thứ tự ưu tiên giá trị.                        |
| `constants`             | Cả 8 app                                                       | Dùng chung giới hạn điểm, số ảnh và độ dài nhận xét giữa DTO và Booking. Giữ mã quyền, hành động và trạng thái. |
| `decorators`            | BFF, Booking, Identity, Payment                                | Giữ metadata quyền và ngữ cảnh RPC.                                                                             |
| `entities`              | Booking, Payment                                               | Giữ ánh xạ TypeORM.                                                                                             |
| `guards`                | BFF                                                            | Giữ xác thực và kiểm tra quyền.                                                                                 |
| `interceptors`          | Cả 8 app                                                       | Chỉ thêm test truyền process ID và deadline qua hai RPC. Giữ cách bọc phản hồi và lỗi.                          |
| `interfaces`            | Cả 8 app                                                       | DTO dùng mẫu ngày giờ chung. Giữ trường HTTP, proto và thông điệp Kafka.                                        |
| `kafka`                 | Audit, Booking, Identity, Media, Notification, Payment         | Tách kiểm tra cấu trúc tên topic và phiên bản, dùng `isUUID` cho UUID v4 khi ghi log.                           |
| `middlewares`           | BFF                                                            | Giữ mã xử lý và log HTTP.                                                                                       |
| `notification-delivery` | Booking, Identity, Notification, Payment                       | Giữ lệnh giao thông báo và xác nhận riêng.                                                                      |
| `saga-orchestration`    | Booking                                                        | Giữ thử lại, phục hồi và bù trừ.                                                                                |
| `schemas`               | Audit, Identity, Media                                         | Giữ schema Mongoose.                                                                                            |
| `utils`                 | AI Agent, BFF, Booking, Identity, Media, Notification, Payment | Thêm kiểm tra ngày, giờ và múi giờ. Phân biệt các trường có quy định loại năm 0000.                             |

ESLint giữ `curly` và ranh giới Nx. Import và biến không dùng báo lỗi, điều kiện thừa theo kiểu báo cảnh báo trong source. Các ngoại lệ import liên app bổ sung dành cho fixture tích hợp. Không thấy thay đổi quyền endpoint, proto, cấu trúc sự kiện, schema, entity hay migration trong diff.

## Phát hiện và giới hạn

Các lỗi sau đã xuất hiện với fixture cũ và được xử lý trong test.

- Trong **Booking (04, 06)**, lưu lại hành khách thiếu ID tạo thêm một mục lịch sử, khiến test nhận 7 mục thay vì 6. Fixture gửi lại ID đã lưu. Chuyến sang ngày khởi hành theo giờ Việt Nam phải dùng `in_progress`.
- Trong **Identity (09)**, sau các ca giả lập thời gian lời mời, bốn ca nhật ký phiên chờ Kafka quá 10 giây. Đã chỉnh đồng hồ và đồng bộ nhật ký trong fixture.
- Trong **Payment (12, 13)**, fixture email thiếu hai topic đối soát khiến các ca chờ Kafka hết hạn. Giả lập riêng `Date.now()` khiến ca hủy và giao dịch muộn sai trạng thái. Đã đồng bộ đồng hồ và đối chiếu thời điểm hết hạn trong nhật ký với lịch sử thanh toán.

Lượt chạy tích hợp cùng build và lint ghi nhận hai ca lỗi. Hủy đơn sau khi thay chuyến trả HTTP 500 và ca xử lý thanh toán đồng thời vượt 20 giây. Cả hai ca đạt khi chạy riêng rồi chạy lại toàn bộ `booking-payment-http` theo thứ tự cũ với cùng thời hạn (88 đạt, 2 ca trình duyệt chưa bật). Chưa đủ bằng chứng xác định nguyên nhân. Các lượt ở ticket 12–16 có ca trình duyệt chưa bật. Cloudinary, email và mô hình AI dùng nhà cung cấp mô phỏng. Ca hoàn tiền không chuyển tiền thật. Chưa xác nhận lỗi nghiệp vụ hoặc vấn đề kiến trúc ngoài phạm vi từ các kết quả này.

## Rà soát quy ước

Đã sửa đường dẫn thư mục dùng chung trong tài liệu theo alias Booking và chuyển điều kiện ngày tập trung về thư mục này. Đã đặt tên các giới hạn đánh giá và gộp kiểm tra thông tin liên hệ khi nhân viên tạo hoặc sửa đơn. Sau các thay đổi này, 64/64 ca thuộc 6 bộ HTTP về tạo đơn, liên hệ, đánh giá, lịch khởi hành và tập trung đạt. Đã kiểm tra lại kiểu dữ liệu, lint và build BFF, Booking cùng các app phụ thuộc.

## Đối chiếu spec

Rà soát tĩnh diff so với `main` và các file mới chưa phát hiện thay đổi ngoài phạm vi hoặc tiêu chí còn thiếu. Đã đối chiếu riêng thứ tự lỗi, cách kiểm tra đầu vào, truy vấn có khóa và phạm vi giao dịch.

## Kết quả kiểm tra trước khi tập trung cấu hình

Kết quả được tổng hợp theo lần chạy mới nhất của từng ca trong 119 bộ test, không cộng trùng các lần chạy lại. Đã dùng Node.js 26.13 và PostgreSQL, MongoDB, Redis, Kafka thử nghiệm tách riêng. Các luồng liên app đã được chạy lại sau khi tích hợp thay đổi liên quan.

| Nhóm                                                | Bộ test | Đạt | Chưa bật |
| --------------------------------------------------- | ------: | --: | -------: |
| BFF                                                 |      51 | 434 |        2 |
| Payment                                             |      24 | 236 |        3 |
| Audit, Identity, Media, configuration, interceptors |      13 | 110 |        0 |
| Kafka và Saga                                       |      31 | 294 |        0 |

Hai ca BFF chưa bật kiểm tra trình duyệt cho Saga và thông báo. Ba ca Payment chưa bật kiểm tra trình duyệt cho phiếu hoàn, thông báo của khách và chứng từ. Không có ca nào bị bỏ qua do thiếu database hay Kafka. Đã bật riêng ca Audit phục hồi sau khi Kafka xóa sự kiện hết hạn.

Prettier, kiểm tra diff, typecheck và build cả 8 app đạt. ESLint quét 860 file, 0 lỗi và 272 cảnh báo của `no-unnecessary-condition`. Cần xem xét từng cảnh báo vì kiểu gRPC và kết quả truy vấn có thể không thể hiện dữ liệu thiếu lúc chạy. Không thay đổi schema, migration, proto, mã quyền hoặc định dạng Kafka.

## Bổ sung sau khi tập trung cấu hình

AI Agent đăng ký `AGENT_CONFIG` trong `src/configuration/index.ts`. Các service nhận cấu hình qua NestJS. BFF đọc giới hạn chat khi nạp controller. Trước đây, một số giá trị sai chỉ gây lỗi khi gọi chat. Nay `AI_AGENT_CHAT_PER_MINUTE=0` làm BFF dừng khởi động và `AI_AGENT_MAX_TOOL_CALLS=11` làm AI Agent dừng khởi động. Khi triển khai, cần khởi động lại app tương ứng sau khi đổi biến môi trường. `AI_AGENT_SYNC_SECONDS=0` vẫn tắt đồng bộ, còn chuỗi rỗng dùng mặc định 300 giây.

Đã nạp cấu hình của cả 8 app và xác nhận 37 trường hợp cấu hình sai bị từ chối. Sau khi thay `envNumber`, 118 ca trong 10 bộ test liên quan đạt. Các kết quả này và lượt kiểm tra sau review được ghi riêng vì có ca chạy lại.

Sau review, Booking dùng chung `requireBookingNote()` khi xác nhận và hủy đơn, sau bước kiểm tra người thao tác. Notification lấy số ngày lưu từ cấu hình đã kiểm tra. Hai bộ test Payment kiểm tra cấu hình Redis trước khi tạo provider. Cổng 0 bị từ chối, cổng 6381 được giữ nguyên trong phép thử riêng.

Lượt cuối đạt 57 ca thuộc 7 bộ test, gồm 32 ca trợ lý và cấu hình khởi động, 11 ca xác nhận và hủy đơn, 9 ca thông báo và 5 ca Payment được chọn. Một ca xác nhận đơn ban đầu kết nối nhầm cổng Kafka mặc định và đạt khi chạy lại với broker thử nghiệm. Không chạy lại toàn bộ 119 bộ test. Prettier, typecheck và build các app liên quan đạt. ESLint kiểm tra 6 file TypeScript, không có lỗi và còn một cảnh báo ở `request.reason?.trim()` trong Booking. Giữ kiểm tra này để xử lý trường bị thiếu khi gọi gRPC trực tiếp.
