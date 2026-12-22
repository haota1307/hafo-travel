# Thanh toán chuyển khoản qua mã QR với SePay

**Status:** resolved

Đã nghiệm thu local với 78 kiểm thử qua 14 bộ kiểm thử, dùng PostgreSQL và Kafka thật. Webhook và phản hồi lịch sử SePay được mô phỏng tại máy. Bước kiểm chứng riêng với SePay Test Mode bên dưới chưa chạy vì chưa có cấu hình tài khoản thử nghiệm.

## Mục tiêu và phạm vi

### Vấn đề

Đội phát triển cần kiểm chứng khả năng thu tiền trước khi hoàn thiện luồng đặt tour. Payment hiện mới có khung module. Bên gọi chưa thể tạo yêu cầu thanh toán, lấy thông tin chuyển khoản hoặc xác định tiền đã về sau khi mất phản hồi.

Khách có thể nhập sai mã, chuyển sai số tiền hoặc thanh toán đúng hạn nhưng ngân hàng báo muộn. Nếu một khoản đã được cấp lại QR, hai giao dịch có thể cùng hợp lệ. Người vận hành cần thấy cả hai khoản tiền vào và biết giao dịch nào đã dùng để xác nhận thanh toán.

### Giải pháp

Payment cung cấp cho dịch vụ nội bộ một cách tạo, tra cứu và hủy yêu cầu thanh toán độc lập với Booking. Mỗi yêu cầu có QR và thông tin chuyển khoản dễ nhập tay. Payment nhận webhook SePay, kiểm tra lại lịch sử khi thiếu thông báo và phát kết quả qua Kafka. Mỗi khoản cần thu chỉ được xác nhận một lần. Giao dịch chưa khớp được giữ lại để người có quyền đối soát qua API nội bộ.

### Câu chuyện người dùng

1. Là lập trình viên tích hợp, tôi muốn tạo và tra cứu yêu cầu khi chưa có đơn tour thật để kiểm chứng toàn bộ luồng thu tiền.
2. Là lập trình viên Booking, tôi muốn dùng cùng mã tham chiếu cho tiền cọc và phần còn lại để theo dõi hai khoản riêng của một đơn.
3. Là lập trình viên Booking, tôi muốn chỉ định thời hạn thanh toán để khớp với thời gian giữ chỗ.
4. Là bên gọi, tôi muốn gửi lại yêu cầu sau khi mất phản hồi để lấy đúng mã đã cấp mà không tạo thêm lần thu.
5. Là bên gọi, tôi muốn biết khi khóa chống trùng bị dùng với dữ liệu khác để tránh gửi nhầm thông tin thanh toán cho khách.
6. Là khách hàng, tôi muốn quét QR có sẵn tài khoản, số tiền và nội dung để giảm thao tác nhập liệu.
7. Là khách hàng, tôi muốn có mã ngắn, ít ký tự dễ nhầm và thông tin ngân hàng riêng từng trường để chuyển khoản khi không quét được QR.
8. Là khách hàng, tôi muốn nhận lại mã và thời hạn cũ khi mở lại yêu cầu còn hiệu lực để biết chính xác mình còn bao lâu.
9. Là khách hàng, tôi muốn nhận mã mới khi mã cũ hết hạn để tiếp tục thanh toán cùng khoản tiền.
10. Là bên gọi, tôi muốn hủy yêu cầu đang chờ khi khách đổi lựa chọn để tiền chuyển sau đó được kiểm tra riêng.
11. Là nhân viên kinh doanh, tôi muốn giữ lịch sử số tiền cũ khi điều chỉnh tiền cọc để giải thích được từng lần yêu cầu khách chuyển tiền.
12. Là khách hàng, tôi muốn giao dịch được xét theo giờ ngân hàng ghi nhận để không bị coi là trả trễ do thông báo đến muộn.
13. Là khách hàng, tôi muốn có thể chuyển lại đúng số tiền khi đã chuyển sai để hoàn tất yêu cầu vẫn còn hạn.
14. Là người phụ trách đối soát, tôi muốn thấy riêng từng lần chuyển thiếu hoặc thừa để xử lý số tiền thực nhận.
15. Là người phụ trách đối soát, tôi muốn các khoản thiếu mã hoặc có nhiều mã được giữ riêng để tránh ghép nhầm giữa các khách trả cùng số tiền.
16. Là người phụ trách đối soát, tôi muốn phân biệt một thông báo gửi lại với hai lần chuyển thật để không bỏ sót tiền khách đã trả thêm.
17. Là người phụ trách đối soát, tôi muốn nhận biết tiền về cho yêu cầu đã hủy để xử lý mà không tự khôi phục đơn.
18. Là lập trình viên Booking, tôi muốn mỗi khoản chỉ có một kết quả thành công dù khách trả theo hai mã để không hoàn tất đơn hai lần.
19. Là khách hàng, tôi muốn yêu cầu mới ngừng chờ ngay khi mã cũ được xác nhận để tránh thanh toán lại.
20. Là người phụ trách đối soát, tôi muốn tra cứu danh sách, chi tiết và lý do cần kiểm tra để quyết định cách xử lý từng giao dịch.
21. Là người có quyền đối soát, tôi muốn ghép khoản tiền thực nhận với yêu cầu phù hợp khi khách ghi sai mã để xác nhận đúng người đã thanh toán.
22. Là người có quyền đối soát, tôi muốn ghi lý do đã xử lý một giao dịch chưa ghép được để kết thúc việc kiểm tra mà không tạo thanh toán giả.
23. Là người quản lý, tôi muốn tra cứu ai đã xử lý giao dịch và vì sao để kiểm tra các quyết định thủ công.
24. Là người quản lý, tôi muốn tách quyền xem, đối soát và đồng bộ để nhân viên chỉ thực hiện được thao tác được giao.
25. Là người vận hành, tôi muốn hệ thống tự tìm giao dịch thiếu webhook và tiếp tục từ lần đồng bộ trước để tránh bỏ sót tiền sau sự cố.
26. Là người vận hành, tôi muốn chọn khoảng thời gian đồng bộ thủ công để kiểm tra lịch sử cũ mà không nhập toàn bộ lịch sử khi kích hoạt.
27. Là dịch vụ nhận kết quả, tôi muốn nhận biết phiên bản trạng thái mới nhất để không ghi đè kết quả thành công bằng sự kiện hết hạn đến sau.
28. Là dịch vụ nhận kết quả, tôi muốn nhận lại sự kiện sau khi Kafka phục hồi với cùng định danh để xử lý an toàn khi mất phản hồi.
29. Là người vận hành, tôi muốn chỉ nhận thông báo đã xác thực và tách dữ liệu thử khỏi giao dịch thật để bảo vệ kết quả thu tiền.
30. Là lập trình viên, tôi muốn chạy thử ngoại tuyến và kiểm chứng với SePay Test Mode để phát triển mà không phải chuyển tiền thật.
31. Là lập trình viên tích hợp, tôi muốn dùng cùng contract khi thay nhà cung cấp để giữ nguyên luồng nghiệp vụ của bên gọi.
32. Là lập trình viên tiếp quản, tôi muốn có hướng dẫn cấu hình, ví dụ Booking và cách kiểm tra sự cố để tự xác minh một khoản thu từ lúc tạo đến lúc nhận kết quả.

## Hành vi mong muốn

### Tạo và kết thúc yêu cầu

- Bên gọi cung cấp mã tham chiếu, số tiền và nội dung cần thu. Payment trả thông tin hiển thị mã QR gồm tài khoản nhận, số tiền VND và nội dung chuyển khoản chứa mã thanh toán. Mỗi môi trường cấu hình một tài khoản nhận.
- Với VietinBank, nội dung chuyển khoản hiển thị và mã QR dùng `SEVQR <mã thanh toán>` để hỗ trợ tài khoản cá nhân và hộ kinh doanh. Mã thanh toán dùng để đối soát giữ nguyên.
- Để khách dễ nhập tay, mã thanh toán gồm tiền tố `DH` và 5 ký tự ngẫu nhiên trong `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, ví dụ `DH7K3M9`. Chấp nhận chữ thường khi nhận tiền. Nếu trùng mã trong PostgreSQL, sinh lại mã khác. Không cấp lại mã đã dùng kể cả khi yêu cầu đã hết hạn hoặc bị hủy.
- Bên gọi xác định từng khoản cần thu bằng `collectionId`. Tiền cọc và phần còn lại của cùng đơn dùng chung `referenceId` nhưng khác `collectionId`. Khi cấp lại QR sau khi hết hạn, giữ nguyên `collectionId` và tạo yêu cầu mới với `paymentId` và mã thanh toán mới.
- Mỗi khoản cần thu có tối đa một yêu cầu đang chờ. Mở lại trang khi yêu cầu còn hiệu lực trả về cùng mã và thời hạn ban đầu. Một khoản đã thanh toán thành công không được cấp thêm mã.
- Số tiền của mỗi `collectionId` cố định. Payment từ chối yêu cầu đổi số tiền dù bên gọi dùng khóa chống trùng mới. Khi cần điều chỉnh, bên gọi hủy yêu cầu đang chờ rồi tạo khoản cần thu mới với `collectionId` khác. Payment giữ lịch sử khoản cũ để đối soát.
- Bên gọi cấp một `idempotencyKey` cho mỗi lần tạo. Gửi lại cùng khóa và cùng dữ liệu trả về yêu cầu đã tạo, kể cả khi yêu cầu đã kết thúc. Dùng lại khóa với dữ liệu khác bị từ chối. Lần thu mới dùng khóa mới.
- Yêu cầu chờ thanh toán trong 15 phút kể từ khi tạo, trừ khi bên gọi chỉ định thời hạn khác. Bên gọi có thể hủy khi yêu cầu còn chờ thanh toán. Sau khi hết hạn, khách cần yêu cầu mới với mã thanh toán mới để tiếp tục.
- Bên gọi tra cứu được trạng thái yêu cầu. Payment phát kết quả qua Kafka. Booking chịu trách nhiệm về đơn và chỗ giữ khi tích hợp sau này.
- Yêu cầu có bốn trạng thái gồm `PENDING` (chờ thanh toán), `SUCCEEDED` (thành công), `EXPIRED` (hết hạn) và `CANCELLED` (đã hủy). Tình trạng đối soát thuộc giao dịch nhận tiền.

### Ghi nhận tiền chuyển khoản

- Payment lưu giao dịch nhận tiền. Chỉ tự động xác nhận khi một giao dịch đúng mã, đúng số tiền và đúng hạn cho yêu cầu chưa thanh toán, chưa bị hủy.
- Chỉ xác nhận thành công một lần cho mỗi `collectionId`, kể cả khi xác nhận thủ công hay xử lý đồng thời. Khi đã xác nhận một giao dịch, mọi giao dịch khác cho cùng khoản cần thu đều cần đối soát, dù chuyển theo mã cũ hay mới.
- Payment quy đổi thời điểm giao dịch theo múi giờ của nhà cung cấp và lưu thời gian theo UTC. Giao dịch đúng hạn nếu thời điểm ngân hàng ghi nhận nhỏ hơn hoặc bằng `expiresAt`, kể cả khi webhook đến muộn.
- Khi phát hiện tiền vào đúng hạn sau khi yêu cầu hết hạn và khoản cần thu chưa được thanh toán, Payment chuyển yêu cầu cũ từ `EXPIRED` sang `SUCCEEDED` và phát sự kiện thành công với phiên bản trạng thái cao hơn. Nếu cùng khoản cần thu có yêu cầu mới đang chờ, Payment đồng thời hủy yêu cầu mới với lý do khoản thu đã được thanh toán. Booking quyết định cách xử lý chỗ đã nhả.
- Giao dịch thiếu hoặc thừa tiền, chuyển sau hạn, chuyển sau khi hủy hay chuyển thêm cho yêu cầu đã thanh toán đều cần đối soát. Không cộng dồn nhiều lần chuyển, tự khôi phục đơn hoặc xác nhận lại một yêu cầu đã thanh toán.
- Chấp nhận nội dung có văn bản khác nếu xác định được duy nhất một mã hợp lệ. Nếu thiếu mã, mã không tồn tại, có nhiều mã khác nhau, mã thừa ký tự hoặc mã SePay tách ra mâu thuẫn với nội dung, lưu giao dịch chưa ghép để đối soát. Không suy đoán dựa vào số tiền.
- Nếu đã xác nhận thành công rồi mới phát hiện mã mâu thuẫn từ nguồn còn lại, giữ `SUCCEEDED`, đưa giao dịch vào đối soát với lý do `CONFLICTING_CODE` và phát một sự kiện yêu cầu đối soát. Người phụ trách có thể đánh dấu đã xử lý kèm lý do. Không ghép lại giao dịch đã sử dụng.
- Chuyển thiếu hoặc thừa tiền không kết thúc yêu cầu. Nếu khách chuyển lại đúng số tiền trong thời hạn, xác nhận giao dịch đúng và giữ khoản chuyển sai trong danh sách cần đối soát.
- Nếu Payment đã hủy yêu cầu trước khi nhận thông báo thì giao dịch cần đối soát, kể cả khi tiền đã về trước thời điểm hủy. Giữ nguyên kết quả hủy.

### Khôi phục giao dịch và đối soát

- Payment định kỳ tra cứu [lịch sử giao dịch SePay](https://developer.sepay.vn/vi/sepay-api/v2/giao-dich/danh-sach) để bổ sung các khoản tiền vào bị bỏ sót. Lịch sử và webhook dùng chung quy tắc ghi nhận. Mỗi mã giao dịch của cùng nhà cung cấp chỉ được lưu một lần, kể cả khi hai nguồn đến đồng thời.
- Webhook là nguồn cập nhật chính. Lần đồng bộ tự động đầu tiên chỉ lấy giao dịch từ thời điểm kích hoạt tích hợp. Mặc định đồng bộ mỗi 5 phút, lưu tiến độ để tiếp tục khi khởi động lại. Người có quyền có thể chạy lại theo khoảng thời gian, kể cả trước khi kích hoạt.
- Người phụ trách dùng API nội bộ để xem danh sách giao dịch cần đối soát, chi tiết và nguyên nhân, ghép giao dịch với yêu cầu phù hợp hoặc đánh dấu đã xử lý kèm lý do. Payment lưu lịch sử thao tác và người xử lý.
- Xác nhận thủ công chỉ áp dụng cho giao dịch thực tế đã ghi nhận, chưa sử dụng, đúng số tiền và yêu cầu còn hiệu lực. Bắt buộc ghi lý do và người xác nhận. Nhân viên không được tự tạo giao dịch nhận tiền.

## Quyết định triển khai

### Trách nhiệm và dữ liệu

- BFF sở hữu HTTP, kiểm tra dữ liệu và quyền thao tác. Payment sở hữu nghiệp vụ và dữ liệu PostgreSQL riêng. Booking xác định khoản cần thu và quyết định trạng thái đơn, giữ chỗ khi tích hợp sau này.
- Dùng module Transaction hiện có cho yêu cầu, giao dịch nhận tiền và đối soát. Module Provider tách tích hợp SePay và nhà cung cấp giả lập sau cùng một giao diện. Giữ nguyên module Refund.
- Theo ADR 0004, lưu khóa chống trùng, kết quả tạo và yêu cầu trong cùng giao dịch. Theo ADR 0007, lưu giao dịch nhận tiền độc lập với yêu cầu, bảo đảm duy nhất theo nhà cung cấp và mã giao dịch. Cả webhook, đồng bộ lịch sử và thao tác thủ công đều phải tuân thủ giới hạn một lần thành công trên mỗi khoản cần thu.
- Khi xác nhận mã cũ và hủy mã mới, lưu cả hai thay đổi và các sự kiện tương ứng trong cùng giao dịch. Mỗi sự kiện gắn với đúng yêu cầu để bên nhận phân biệt việc hủy mã thay thế với hủy khoản đã thu.

### Cấu hình SePay

- Local mặc định dùng `mock` độc lập với SePay. Chế độ `test` dùng [SePay Test Mode](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/mo-phong-giao-dich). Chỉ kết nối giao dịch thật khi chọn rõ `production`.
- Cấu hình bằng biến môi trường gồm chế độ, ngân hàng, tài khoản nhận, khóa xác thực webhook, API Token tra cứu lịch sử, tiền tố mã, thời hạn thanh toán mặc định và chu kỳ đồng bộ. Không lưu bí mật trong source hoặc xây màn hình cấu hình ở bản đầu.
- [Cấu hình nhận diện mã](https://developer.sepay.vn/vi/sepay-webhooks/cau-hinh-ma-thanh-toan) riêng cho Test Mode và Live với tiền tố tương ứng, hậu tố chữ và số có độ dài tối thiểu và tối đa đều là 5. Nhận cả giao dịch thiếu mã để đối soát.
- [Xác thực webhook bằng HMAC-SHA256](https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc) trên nội dung gốc theo quy định SePay. Từ chối thông báo không xác thực được trước khi ghi nhận giao dịch.

### Quyền và contract liên quan

- Mở rộng contract gRPC `payment.v1` cho dịch vụ nội bộ tạo, tra cứu và hủy yêu cầu. BFF tiếp nhận [webhook SePay](https://developer.sepay.vn/vi/sepay-webhooks/tao-qr-va-form-thanh-toan) qua HTTP và chuyển tới Payment.
- Khi tạo, bên gọi gửi `referenceId`, `collectionId`, `idempotencyKey`, số tiền VND, nội dung cần thu và thời hạn nếu muốn thay giá trị mặc định. Khi gửi lại cùng thao tác, dùng lại khóa. Khi chủ động cấp lại QR sau hạn, dùng khóa mới cho cùng khoản cần thu.
- Kết quả tạo yêu cầu cung cấp thông tin hiển thị QR và các trường riêng để khách có thể sao chép khi chuyển khoản thủ công.

| Trường                                                                            | Nội dung                                        |
| --------------------------------------------------------------------------------- | ----------------------------------------------- |
| `paymentId`, `referenceId`, `collectionId`                                        | Yêu cầu, tham chiếu nghiệp vụ và khoản cần thu  |
| `paymentCode`, `amount`, `currency`                                               | Mã thanh toán, số tiền và đơn vị VND            |
| `status`, `expiresAt`                                                             | Trạng thái và thời điểm hết hạn                 |
| `bankTransfer.bankCode`, `bankTransfer.accountNumber`, `bankTransfer.accountName` | Mã ngân hàng, số tài khoản và tên chủ tài khoản |
| `bankTransfer.transferContent`, `bankTransfer.qrCodeUrl`                          | Nội dung chuyển khoản và đường dẫn ảnh QR       |

### Phân quyền và sự kiện

- BFF kiểm tra `payment.read` khi xem yêu cầu và giao dịch, `payment.reconcile` khi ghép hoặc xử lý đối soát, `payment.sync` khi chạy đồng bộ thủ công. Quyền mở trang thanh toán không tự cấp các quyền này.
- Payment ghi thay đổi nghiệp vụ và sự kiện chờ gửi vào Outbox trong cùng giao dịch PostgreSQL. Khi gửi lại, giữ nguyên định danh sự kiện theo ADR 0006.
- Mỗi thay đổi trạng thái yêu cầu tăng phiên bản trạng thái trong payload. Trường `version` của thông điệp Kafka vẫn là phiên bản contract theo ADR 0006.

| Sự kiện                                    | Thời điểm phát                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------------- |
| `payment.event.succeeded.v1`               | Yêu cầu được xác nhận thanh toán thành công                                  |
| `payment.event.expired.v1`                 | Yêu cầu hết hạn                                                              |
| `payment.event.cancelled.v1`               | Yêu cầu bị hủy theo đề nghị của bên gọi hoặc vì khoản thu đã được thanh toán |
| `payment.event.reconciliation-required.v1` | Giao dịch cần đối soát                                                       |
| `payment.event.reconciled.v1`              | Giao dịch đã được đối soát                                                   |

## Kiểm chứng

Kiểm thử tích hợp qua một luồng xuyên suốt như khi dịch vụ nội bộ và người vận hành sử dụng hệ thống. Thay SePay bằng nhà cung cấp giả lập có thể điều khiển thời điểm giao dịch và thời điểm gửi thông báo độc lập. Dùng PostgreSQL và Kafka thật với dữ liệu, topic và nhóm nhận tách biệt cho từng kịch bản.

1. **Tạo yêu cầu qua gRPC Payment.** Dùng bên gọi mô phỏng Booking để tạo, tra cứu và hủy. Kiểm tra các định danh, mã, số tiền, thời hạn và thông tin chuyển khoản trả về. Thử mất phản hồi, gửi lại và tạo đồng thời.
2. **Gửi thông báo qua HTTP BFF.** Gửi webhook đã ký, sai chữ ký, gửi lặp hoặc bỏ qua webhook để tác vụ đồng bộ tìm cùng giao dịch. Dùng API nội bộ với các quyền khác nhau để kiểm tra ghép, xác nhận, đánh dấu đã xử lý, xem lịch sử và chạy lại đồng bộ.
3. **Quan sát kết quả qua API và Kafka.** So sánh trạng thái tra cứu, các giao dịch cần đối soát và sự kiện bên nhận thực sự nhận được. Kiểm tra cả hai thứ tự nhận tiền theo mã cũ và mới, kể cả khi đến đồng thời. Phân biệt một sự kiện được giao lại cùng định danh với hai lần xác nhận nghiệp vụ.
4. **Kiểm tra phục hồi.** Tạm ngắt Kafka, khởi động lại Payment rồi phục hồi kết nối. Xác minh kết quả vẫn tra cứu được, thông điệp còn thiếu được gửi và tiến độ đồng bộ được giữ. Khi thao tác ghi thất bại, kiểm tra qua API và bên nhận rằng không có thay đổi dở dang.
5. **Kiểm chứng tích hợp SePay.** Trong Test Mode, mô phỏng giao dịch đúng mã và thiếu mã. Đối chiếu dữ liệu nhận qua webhook và lịch sử với kết quả tra cứu. Tách bước này khỏi bộ kiểm thử tự động chạy ngoại tuyến.

Dùng lại cách khởi tạo BFF, gRPC và PostgreSQL trong kiểm thử tạo phiếu tư vấn, cách kiểm tra phục hồi trong bộ kiểm thử Audit Outbox và cách quan sát sự kiện trong ví dụ thanh toán Kafka. Kiểm tra hành vi bên gọi và bên nhận quan sát được, tránh phụ thuộc thứ tự gọi hàm, câu truy vấn hoặc cấu trúc lưu trữ nội bộ.

## Tiêu chí nghiệm thu

- [x] Khi Booking chưa hoạt động, dịch vụ nội bộ vẫn tạo được yêu cầu, nhận thông tin QR và tra cứu trạng thái.
- [x] Khi nhận thông báo hợp lệ cho giao dịch khớp yêu cầu, Payment lưu giao dịch, trả kết quả thành công khi tra cứu và phát sự kiện qua Kafka.
- [x] Có thể kiểm thử luồng tạo và tra cứu bằng nhà cung cấp giả lập qua cùng interface mà không đổi contract của bên gọi.
- [x] Với đơn 10 triệu đồng, thanh toán yêu cầu đặt cọc 3 triệu đồng không làm thay đổi yêu cầu thu 7 triệu đồng còn lại. Hai mã QR dùng cùng tài khoản nhận và có mã thanh toán riêng.
- [x] Yêu cầu mặc định hết hạn sau 15 phút. Nếu bên gọi chọn 20 phút, giao dịch đúng mã và đủ tiền ở phút 19 vẫn được xác nhận khi webhook đến ở phút 21.
- [x] Tiền chuyển sau hạn hoặc sau khi bên gọi hủy yêu cầu đang chờ được lưu để đối soát. Yêu cầu mới sau khi hết hạn có mã mới.
- [x] Với yêu cầu 5 triệu đồng, chuyển 3 triệu, 6 triệu hoặc hai lần 2,5 triệu đều cần đối soát. Nếu chuyển hai lần riêng biệt mỗi lần 5 triệu đúng hạn, chỉ xác nhận lần đầu và đối soát lần sau.
- [x] Khi thiếu mã hoặc mã không khớp, giao dịch vẫn cần đối soát dù chỉ có một yêu cầu đang chờ với cùng số tiền.
- [x] Khi mất phản hồi sau khi tạo, gửi lại cùng khóa và dữ liệu trả về cùng yêu cầu, mã thanh toán và thời hạn. Đổi số tiền với cùng khóa bị từ chối.
- [x] Khi webhook bị mất, tác vụ định kỳ tìm và xử lý giao dịch. Khi cùng giao dịch đến lại qua webhook hoặc cả hai nguồn xử lý đồng thời, chỉ có một bản ghi và một sự kiện cho mỗi thay đổi nghiệp vụ.
- [x] Với yêu cầu 5 triệu đồng, khách chuyển 2 triệu rồi chuyển 5 triệu đúng hạn. Yêu cầu thành công và khoản 2 triệu vẫn cần đối soát.
- [x] Tiền về lúc 10 giờ, yêu cầu bị hủy lúc 10 giờ 01 và webhook đến lúc 10 giờ 02. Yêu cầu vẫn bị hủy, giao dịch cần đối soát và không phát sự kiện thành công.
- [x] Người phụ trách xem được lý do cần đối soát, ghép được giao dịch phù hợp và có thể đánh dấu đã xử lý kèm lý do. Lịch sử thể hiện người thực hiện từng thao tác và tra cứu được sau khi đối soát.
- [x] Mỗi thay đổi trong bảng sự kiện tạo đúng loại sự kiện tương ứng. Khi Kafka tạm ngừng, kết quả vẫn tra cứu được và Outbox gửi tiếp khi Kafka phục hồi. Khi ghi nghiệp vụ bị hoàn tác, không có sự kiện chờ phát.
- [x] Mã sinh ra gồm 7 ký tự, không chứa `O`, `0`, `I`, `1`. Khi sinh trùng mã cũ, kể cả khi tạo đồng thời, mỗi yêu cầu mới vẫn có mã riêng. Nội dung `dh7k3m9` nhận diện đúng `DH7K3M9`.
- [x] Môi trường local mặc định không gọi SePay. Giao dịch thử không tác động đến dữ liệu thật. Webhook thiếu hoặc sai chữ ký bị từ chối, không tạo giao dịch hay sự kiện.
- [x] Sau khi khởi động lại, đồng bộ tiếp tục từ tiến độ đã lưu. Chạy lại khoảng thời gian đã đồng bộ không nhân đôi giao dịch.
- [x] Người chỉ có quyền xem không thể xác nhận hoặc chạy đồng bộ. Xác nhận thủ công bị từ chối nếu thiếu lý do, giao dịch đã dùng, sai số tiền hoặc yêu cầu đã kết thúc.
- [x] Với yêu cầu 5 triệu đồng, khách chuyển 6 triệu rồi chuyển 5 triệu đúng hạn. Yêu cầu thành công và khoản 6 triệu vẫn cần đối soát.
- [x] Khi xác nhận tiền về đúng hạn sau khi đã phát `expired`, sự kiện `succeeded` có phiên bản trạng thái cao hơn, kể cả khi bên nhận đọc hai sự kiện theo thứ tự ngược lại.
- [x] Khi mở lại hoặc tạo đồng thời cho cùng khoản cần thu với cùng dữ liệu, chỉ có một yêu cầu đang chờ. Kết quả trả đủ các trường trong bảng và giữ nguyên thời hạn. Nội dung, tài khoản và số tiền trên QR khớp dữ liệu chuyển khoản thủ công.
- [x] Sau khi mã mới đã được thanh toán, thông báo đến muộn về khoản chuyển đúng hạn theo mã cũ chỉ tạo giao dịch cần đối soát. Hai giao dịch đến đồng thời cũng chỉ phát sinh một lần xác nhận thành công cho cùng khoản cần thu.
- [x] Khi tiền về đúng hạn theo mã cũ và mã mới vẫn đang chờ, yêu cầu cũ thành công, yêu cầu mới bị hủy với lý do khoản thu đã được thanh toán. Payment phát `succeeded` cho yêu cầu cũ và `cancelled` cho yêu cầu mới. Tiền chuyển tiếp theo mã mới cần đối soát.
- [x] Đổi tiền cọc từ 3 triệu đồng lên 4 triệu đồng với cùng `collectionId` bị từ chối kể cả khi dùng khóa mới. Sau khi hủy yêu cầu đang chờ và tạo khoản mới, tra cứu được cả yêu cầu cũ 3 triệu đồng và yêu cầu mới 4 triệu đồng.
- [x] Với hạn 10 giờ 15 phút 00 giây tại UTC+7, giao dịch hợp lệ lúc 03:14:59 UTC hoặc 03:15:00 UTC được xác nhận trong từng trường hợp độc lập. Giao dịch lúc 03:15:01 UTC cần đối soát.
- [x] Nhận diện đúng `Nguyen Van A thanh toan DH7K3M9`. Đưa `DH7K3M9 DH4X8NP`, `DH7K3M9X` hoặc mã SePay mâu thuẫn với nội dung vào đối soát.
- [x] Lần đồng bộ đầu tiên bỏ qua giao dịch trước khi kích hoạt. Người có quyền vẫn có thể đồng bộ thủ công giai đoạn trước đó.
- [x] Khi triển khai, có hướng dẫn cấu hình SePay, webhook, biến môi trường, chạy mock và Test Mode, contract gRPC và Kafka, ví dụ Booking, kiểm thử và xử lý sự cố đối soát.

## Ngoài phạm vi

- Tích hợp trực tiếp Booking, giữ hoặc nhả chỗ, xác nhận đơn, gửi thông báo cho khách và điều phối Saga.
- Trang thanh toán, màn hình quản trị, API cho khách tự tạo yêu cầu và cập nhật giao diện qua WebSocket hoặc SSE.
- Hoàn tiền, tự động cộng dồn nhiều lần chuyển, cho phép nhân viên tạo giao dịch nhận tiền hoặc tự khôi phục đơn.
- Nhà cung cấp thật khác ngoài SePay, cổng thanh toán chuyển hướng, nhiều tài khoản nhận trong cùng môi trường hoặc tiền tệ khác VND.

## Ghi chú

Các thuật ngữ **Khoản cần thu**, **Yêu cầu thanh toán** và **Giao dịch nhận tiền** theo bảng thuật ngữ nghiệp vụ của dự án. ADR 0004 quy định chống trùng khi thử lại, ADR 0006 quy định giao tiếp Kafka và ADR 0007 giải thích cách tách giao dịch khỏi yêu cầu.

Ví dụ thanh toán trong bộ kiểm thử Kafka hiện mô phỏng các bên tham gia. Khi nghiệm thu tính năng này, dùng Payment thật và mô phỏng bên gọi để kiểm chứng khả năng hoạt động độc lập.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi nghiệp vụ mở trong phạm vi bản đầu.
