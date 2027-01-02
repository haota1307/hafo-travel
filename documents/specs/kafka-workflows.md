# Đồng bộ kiến thức AI, gửi email và điều chỉnh khoản thu qua Kafka

Status: `resolved`

Type: `enhancement`

## Mục tiêu và phạm vi

### Vấn đề

Khách có thể được tư vấn theo nội dung cũ trong lúc chờ lần đồng bộ tiếp theo. Khi dịch vụ gửi thư hoặc thanh toán gián đoạn, nhân viên cần biết yêu cầu nào còn chờ, yêu cầu nào đã thực hiện nhưng mất phản hồi và khi nào có thể thử lại an toàn. Gửi lại sai cách có thể khiến khách nhận thư hết hiệu lực hoặc thanh toán theo số tiền cũ.

### Giải pháp

Cập nhật [nguồn kiến thức](../GLOSSARY.md#tư-vấn-và-chọn-tour) khi nội dung công khai thay đổi. Kiểm tra hiệu lực thư ngay trước khi gửi. Tạm dừng thanh toán cho đúng đơn đang [điều chỉnh khoản thu](../GLOSSARY.md#thanh-toán) đến khi Payment xác nhận. Khách nhận hướng dẫn trên màn hình hiện tại. Nhân viên có quyền theo dõi và khôi phục tác vụ lỗi mà không lặp lại nghiệp vụ đã thành công.

## Hành vi mong muốn

### Tư vấn và quản lý kiến thức

1. Là biên tập viên, tôi muốn lưu bản nháp mà không đưa nội dung chưa duyệt vào câu trả lời cho khách.
2. Là nhân viên quản lý tour, tôi muốn trợ lý cập nhật hành trình sau khi công khai để khách sớm nhận thông tin mới.
3. Là biên tập viên, tôi muốn các lần lưu liên tiếp được gộp theo nguồn để tránh xử lý nhiều bản trung gian.
4. Là khách, tôi muốn trợ lý ngừng dùng nội dung đã ẩn hoặc xóa để không được giới thiệu dịch vụ đã gỡ.
5. Là khách, tôi muốn trợ lý kiểm tra giá, lịch khởi hành và số chỗ khi tư vấn để lựa chọn theo dữ liệu hiện hành.
6. Là quản trị viên, tôi muốn nguồn đã tắt vẫn tắt khi biên tập viên sửa bài để giữ quyền quyết định nội dung được dùng.
7. Là biên tập viên, tôi muốn lưu thay đổi ngay cả khi dịch vụ tạo embedding gặp lỗi để tiếp tục công việc.
8. Là quản trị viên, tôi muốn thấy nguồn lỗi và đồng bộ lại từng nguồn để khôi phục tư vấn trước lần đối chiếu định kỳ.
9. Là người vận hành, tôi muốn hệ thống tự phát hiện nguồn bị bỏ sót để khôi phục sau gián đoạn.

### Gửi email

10. Là người nhận lời mời kích hoạt, tôi muốn nhận một liên kết còn hiệu lực để hoàn tất tạo tài khoản.
11. Là khách đăng ký hoặc xác nhận đăng nhập Google, tôi muốn biết khi nào có thể gửi lại email để tránh tạo nhiều yêu cầu cùng lúc.
12. Là người đặt lại mật khẩu, tôi muốn liên kết cũ mất hiệu lực khi gửi lại để chỉ dùng yêu cầu mới nhất.
13. Là người đặt tour, tôi muốn nhận thư xác nhận đơn và thanh toán đúng một lần cho mỗi yêu cầu dù hệ thống phải thử lại.
14. Là khách đã thanh toán hoặc hủy đơn, tôi muốn hệ thống bỏ lời nhắc thanh toán đang chờ để tránh chuyển tiền nhầm.
15. Là người đặt tour, tôi muốn nhận thông tin tập trung còn hiệu lực để đến đúng nơi khi chuyến có thay đổi.
16. Là nhân viên điều hành, tôi muốn thư nhắc khởi hành, bổ sung hành khách, báo thay đổi, hủy chuyến và cảm ơn vẫn tuân thủ điều kiện gửi riêng để khách nhận đúng thư.
17. Là nhân viên, tôi muốn phân biệt thư chờ gửi, đã gửi và gửi thất bại để hỗ trợ khách chính xác.
18. Là người vận hành, tôi muốn khôi phục kết quả gửi thư bị thất lạc để tránh gửi thêm một bản cho khách.

### Đơn đặt tour và thanh toán

19. Là nhân viên, tôi muốn lưu tổng tiền hoặc hạn giữ chỗ mới khi Payment tạm dừng để tiếp tục xử lý đơn.
20. Là người đặt tour, tôi muốn biết khi nào đơn đang cập nhật thanh toán để tránh sử dụng QR cũ.
21. Là khách, tôi muốn màn hình tự cập nhật khi đồng bộ xong để tiếp tục thanh toán nếu đơn còn đủ điều kiện.
22. Là khách yêu cầu hủy, tôi muốn yêu cầu thanh toán cũ được đóng theo quy tắc của đơn để tránh trả thêm tiền.
23. Là nhân viên đổi chuyến, tôi muốn hệ thống tiếp tục từ bước điều chỉnh khoản thu sau sự cố để không chuyển chỗ hai lần.
24. Là nhân viên xử lý hoàn tiền, tôi muốn khoản cần thu phản ánh kết quả mới nhất để không thu sai phần còn lại.
25. Là nhân viên đối soát, tôi muốn thấy tiền thực nhận qua QR cũ để xử lý khoản không phù hợp với đơn hiện tại.
26. Là nhân viên quản lý đơn, tôi muốn các thay đổi liên tiếp được áp dụng đủ và đúng thứ tự để không mất hạn giữ chỗ hoặc tổng tiền mới.
27. Là nhân viên có quyền, tôi muốn thử lại đúng bước lỗi để không lặp việc đã hoàn tất.
28. Là người giám sát, tôi muốn chỉ nhận cảnh báo khi cần can thiệp để phân biệt sự cố với trạng thái chờ bình thường.

## Quyền và contract liên quan

### Quyết định triển khai chung

- Áp dụng [ADR 0018](../adr/0018-kafka-workflows.md) và [quy ước Kafka](../adr/0006-kafka-messaging.md). Sự kiện mô tả thay đổi đã xảy ra. Lệnh yêu cầu một service xử lý công việc. Bên gửi lưu thông điệp cần chuyển trong cùng giao dịch với thay đổi nghiệp vụ. Khi Kafka gián đoạn, Outbox giữ yêu cầu theo thời hạn nghiệp vụ.
- Dùng hạ tầng chung cho nhận diện thông điệp, liên kết tiến trình, thử lại, hàng đợi lỗi (DLQ), phát lại và theo dõi lỗi. Bên nhận chống trùng theo nghiệp vụ. Việc Kafka nhận thông điệp chưa đủ để đánh dấu tác vụ thành công. Không nhân số lần thử giữa các tầng.
- Giữ gRPC cho truy vấn và thao tác cần kết quả ngay, bộ lập lịch cho công việc theo thời gian, Redis Pub/Sub và SSE cho cập nhật trình duyệt. Kiểm tra phụ thuộc và xử lý các yêu cầu còn chờ trước khi bỏ đường thực thi cũ. Không chạy gRPC dự phòng cho cùng lệnh Kafka.
- Giữ API và giao diện hiện có trong phạm vi có thể. Bổ sung trạng thái và thao tác khôi phục cần thiết trên màn hình tương ứng. BFF kiểm tra quyền kể cả khi gọi API trực tiếp.

### Nguồn kiến thức

- Booking phát sự kiện cho tour, Identity cho trang nội dung website. Sự kiện xác định nguồn, phiên bản và loại thay đổi. AI Agent lấy bản công khai mới nhất qua gRPC theo ngôn ngữ, giữ chính sách hiện có cho nguồn mới và lựa chọn bật/tắt của từng nguồn đã có.
- Gom thay đổi cùng nguồn trong 30 giây, chỉ tạo embedding cho đoạn thay đổi. Loại nguồn bị ẩn hoặc xóa ngay khi nhận sự kiện, kể cả khi đang gom hoặc đang tạo embedding. Kết quả cũ đến muộn không được khôi phục nguồn đã gỡ. Kiểm tra nguồn trước khi trích dẫn theo [ADR 0015](../adr/0015-tour-assistant.md).
- Trợ lý tra cứu giá, chỗ và lịch trực tiếp từ Booking. Khi tạo embedding lỗi, loại phiên bản lỗi thời khỏi truy xuất và vẫn cho phép tra cứu tour trực tiếp. Hết lượt thử thì đưa thông điệp vào DLQ, hiển thị lỗi và cho phép thử lại tại kho kiến thức.
- Duy trì đồng bộ thủ công và đối chiếu toàn bộ nguồn Việt, Anh mỗi 24 giờ theo mặc định. Dùng cấu hình hiện có `AI_AGENT_SYNC_SECONDS` với mặc định mới 86400 giây. Quyền xem gồm `UI:dashboard/knowledge` và `knowledge.read`. Đồng bộ lại cần thêm `knowledge.update`.

### Yêu cầu gửi email

- Identity và Booking phát lệnh `email.send` chỉ gồm mã yêu cầu, service nguồn, loại thư và mã tiến trình. Không đưa token, liên kết xác thực, nội dung thư hay dữ liệu người nhận vào thông điệp, DLQ hoặc thông tin lỗi.
- Trước mỗi lần gửi, Notification lấy nội dung và kiểm tra hiệu lực qua gRPC nội bộ với service nguồn. Chưa kiểm tra được thì chờ thử lại trong hạn. Bỏ qua thư mất hiệu lực, giữ điều kiện hoãn, hủy và thời hạn riêng của từng loại thư. Không áp thời hạn email tài khoản cho email đặt tour hay điều hành chuyến.
- Notification gửi qua Resend, lưu lịch sử bền vững và phát `email.delivery-result` gắn với yêu cầu gốc. Service nguồn ánh xạ kết quả về trạng thái nghiệp vụ hiện có. [Đã gửi](../GLOSSARY.md#email-tài-khoản) nghĩa là nhà cung cấp đã xác nhận tiếp nhận. Kết quả cũ không được ghi đè yêu cầu mới.
- Khi đã ghi nhận thành công, chỉ phát lại kết quả. Nếu chưa rõ kết quả, đối chiếu hoặc thử lại cùng khóa và nội dung trong thời hạn nhà cung cấp bảo đảm chống trùng. Ngoài thời hạn đó không tự gửi thêm khi chưa xác minh được.
- Giữ [chính sách email tài khoản](retry-and-outbox.md#email-tài-khoản) cho lời mời kích hoạt, xác thực đăng ký, đặt lại mật khẩu và xác nhận đăng nhập Google. Quá 15 phút kể từ tiếp nhận mà chưa bắt đầu gửi, kể cả thời gian chờ Kafka, thì đánh dấu thất bại. Liên kết có hiệu lực 30 phút từ lần gửi đầu, không gia hạn khi thử lại.
- Tối đa 6 lần gửi, gồm lần đầu và 5 lần thử lại sau 5, 15, 30, 60 và 180 giây với độ lệch ngẫu nhiên hiện có. Dừng khi lỗi vĩnh viễn. Chỉ cho gửi lại chủ động sau ít nhất 60 giây từ lúc tiếp nhận và khi yêu cầu trước đã gửi hoặc thất bại. Yêu cầu mới dùng khóa mới và vô hiệu hóa ngay liên kết trước.

### Điều chỉnh khoản thu và Saga

- Booking thay hàng đợi `booking_payment_revisions` và đường gọi `syncRevisions()` bằng lệnh qua Outbox và kết quả từ Payment. Áp dụng khi đổi tổng tiền, rút ngắn hạn giữ chỗ, đóng yêu cầu thanh toán khi khách yêu cầu hủy, hủy đơn, hết hạn giữ chỗ, đổi chuyến và cập nhật sau thay đổi hoàn tiền.
- Booking tiếp tục điều phối [năm Saga hiện có](booking-sagas.md). Bước chính và bước bù có điều chỉnh khoản thu đều lưu tiến độ, phát lệnh và chờ kết quả tương ứng. Mỗi thay đổi chỉ có một bên điều phối. Tạo QR và khởi tạo yêu cầu hoàn tiền vẫn dùng gRPC.
- Lệnh mang mã đơn, số thứ tự tăng dần theo đơn, khóa chống trùng, thay đổi cần áp dụng và thông tin liên kết bước xử lý. Dùng `bookingId` làm khóa phân vùng. Payment chờ khôi phục phiên bản bị thiếu, áp dụng tuần tự và trả kết quả đã lưu cho lệnh trùng. Booking ghép kết quả với đúng lệnh và bước đang chờ.
- Trạng thái đồng bộ tách biệt với trạng thái thanh toán của đơn. Khi `pending`, hiển thị “Đang cập nhật thông tin thanh toán”, ẩn QR cũ và từ chối tạo hoặc cấp lại QR. Chỉ chuyển sang `synced` khi đã xác nhận đủ thay đổi. Kiểm tra lại hiệu lực đơn trước khi mở thanh toán. Đơn đã hủy hoặc hết hạn không được mở lại.
- Ghi nhận tiền thực nhận ngay cả khi khách đã lưu QR cũ. Kiểm tra lại số tiền và điều kiện hiện tại của đơn. Nếu không phù hợp, chuyển sang [đối soát](../adr/0007-payment-reconciliation.md), không tự xác nhận đơn hoặc hoàn tiền.
- Khi lỗi, giữ thay đổi hợp lệ và chặn thanh toán bị ảnh hưởng. Phân biệt `failed` với `requires_intervention` khi hết lượt thử hoặc chưa thể xác minh kết quả tài chính. Dùng DLQ khi phù hợp. Mất kết nối không tự kích hoạt hoàn tác. Giữ hạn nghiệp vụ, quy tắc xác minh và bù của từng Saga.
- Màn hình đơn, thanh toán và Saga chỉ hiện thông tin đồng bộ khi chờ hoặc gặp lỗi. Khách thấy hướng dẫn nghiệp vụ. Nhân viên xem lỗi đã lọc và thử lại theo quyền nghiệp vụ. Với Saga, tách `saga.read`, `saga.retry` và `saga.resolve` theo [ADR 0013](../adr/0013-booking-sagas.md). Thử lại không cho phép ép thành công hoặc tự xác nhận kết quả.

## Quyết định kiểm thử

Ưu tiên thao tác qua HTTP/BFF và kiểm tra kết quả qua API, màn hình hoặc dịch vụ nhận. Dùng đồng hồ kiểm soát được cho thời hạn và mô phỏng nhà cung cấp tại biên hệ thống. Kiểm tra nội dung khách nhận, trạng thái có thể đọc lại sau khởi động và số tác động nghiệp vụ. Không ràng buộc kiểm thử vào thứ tự gọi hàm nội bộ.

| Phạm vi                         | Điểm kiểm thử và bộ test hiện có                                                                                                                                                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AI Agent, Booking, Identity     | Mở rộng `assistant-http` và `knowledge` để kiểm tra xuất bản, truy xuất, gỡ nguồn, phân quyền và khôi phục.                                                                                                                                    |
| Identity, Booking, Notification | Dựa trên `account-email-outbox-mongo`, `booking-email-http`, `customer-payment-email-http` và `departure-notifications-http`. Quan sát thư tại nhà cung cấp giả lập và trạng thái trả về cho bên yêu cầu.                                      |
| Booking, Payment, Saga          | Dùng `booking-payment-http`, `customer-booking-payment-http`, `sagas-http` và `payment-reconciliation-required` để kiểm tra QR, giao dịch thực nhận, tiến độ Saga và quyền can thiệp.                                                          |
| Giao nhận và phục hồi           | Bổ sung tình huống tại ranh giới Kafka và Outbox theo `kafka-replay`, `payment-outbox-recovery`, `wait-for-signal` và `worker-recovery` khi HTTP không tạo được lỗi đúng thời điểm. Kiểm tra cả luồng qua broker với service gửi và nhận thực. |

## Tiêu chí nghiệm thu

Xem [kết quả tích hợp và giới hạn kiểm chứng](../.scratch/kafka-workflows/issues/16-workflow-verification.md#kết-quả-tích-hợp). Các kiểm tra giao diện dùng render component và API. Kiểm tra gián đoạn Kafka dùng kết nối riêng của ứng dụng thử nghiệm.

### Giao nhận chung

- [x] Khi Kafka ngừng hoạt động, thao tác hợp lệ vẫn được lưu. Sau khi khởi động lại và kết nối phục hồi, yêu cầu còn hiệu lực được xử lý mà không cần người dùng lặp thao tác. Giao dịch bị hủy không phát sinh tác vụ.
- [x] Khi chuyển đổi còn yêu cầu cũ đang chờ, mỗi yêu cầu được xử lý hoặc kết thúc đúng chính sách một lần. Không có hai đường cùng thực hiện một lệnh.
- [x] Khi phát lại thông điệp hoặc khởi động lại sau khi đã thực hiện nghiệp vụ, không phát sinh thêm thư, khoản thu, lần chuyển chỗ hay lần bù.

### Kiến thức AI

- [x] Bản nháp không xuất hiện khi tư vấn. Công khai tour hoặc trang nội dung tạo nguồn theo chính sách hiện có. Sửa nguồn đã tắt không tự bật lại.
- [x] Lưu 5 lần trong 30 giây chỉ lập chỉ mục bản mới nhất cho nguồn tương ứng. Đoạn không đổi không cần tạo lại embedding. Nguồn khác vẫn cập nhật độc lập.
- [x] Ẩn hoặc xóa trong lúc chờ hoặc đang cập nhật loại nguồn khỏi truy xuất ngay khi nhận sự kiện. Phát lại bản cũ không làm nguồn xuất hiện lại.
- [x] Khi embedding lỗi, nội dung website vẫn được lưu, trợ lý không trích bản cũ và vẫn tra cứu được giá, lịch, chỗ trực tiếp. Hết lượt thử thì thấy lỗi trong kho kiến thức và có thông điệp trong DLQ.
- [x] Người chỉ có quyền xem không thể thử lại bằng giao diện hoặc API. Người có quyền đồng bộ lại được nguồn khi dịch vụ phục hồi. Đối chiếu mặc định sau 24 giờ khôi phục nguồn bị bỏ sót và tôn trọng chu kỳ cấu hình.

### Email

- [x] Với cả bốn loại email tài khoản, chờ quá 15 phút trước lần gửi đầu dẫn đến thất bại. Lệnh đến muộn không gửi thư. Lần thử lại dùng cùng liên kết, hết hiệu lực sau 30 phút tính từ lần đầu.
- [x] Lỗi tạm thời tuân thủ lịch thử và giới hạn 6 lần gửi. Lỗi vĩnh viễn dừng ngay. Không cho gửi lại trước 60 giây hoặc khi còn chờ dù đã qua 60 giây.
- [x] Gửi lại hợp lệ cấp liên kết mới và làm mất hiệu lực liên kết cũ. Phản hồi muộn từ lượt trước không thay đổi trạng thái lượt mới.
- [x] Khi tài khoản đã kích hoạt, mật khẩu đã đổi, đơn đã trả tiền hoặc bị hủy, hay điểm hẹn đã thay đổi, thư cũ tương ứng không được gửi. Khi chưa kiểm tra được điều kiện, không gửi theo dữ liệu cũ.
- [x] Khi nhà cung cấp nhận thư rồi mất phản hồi, phục hồi không tạo thư trùng. Khi chỉ mất kết quả trả về service nguồn, phát lại kết quả đưa đúng yêu cầu về trạng thái đã gửi.
- [x] Lệnh, kết quả, thông tin lỗi và DLQ không làm lộ nội dung thư, token hay liên kết xác thực. Nhân viên vẫn theo dõi trạng thái ở màn hình nghiệp vụ hiện có.

### Khoản thu và Saga

- [x] Khi Payment gián đoạn và đơn giảm từ 5 triệu xuống 4 triệu đồng, thay đổi vẫn được lưu. QR cũ bị ẩn, API từ chối tạo hoặc cấp lại QR cho đơn này. Đơn khác không bị chặn. Khi đồng bộ xong, màn hình tự cập nhật theo số tiền còn phải thu.
- [x] Nếu khách vẫn chuyển 5 triệu đồng theo QR cũ, giao dịch được ghi nhận một lần và chuyển đối soát khi không phù hợp. Không tự xác nhận đơn hoặc hoàn tiền.
- [x] Khi phiên bản 3 đến trước phiên bản 2 chứa hạn giữ chỗ mới, đơn vẫn bị chặn đến khi áp dụng đủ thay đổi. Giao trùng lệnh hoặc kết quả không làm mất thời hạn mới hay trả số tiền về phiên bản cũ.
- [x] Yêu cầu hủy, hủy đơn, hết hạn giữ chỗ và thay đổi sau hoàn tiền cập nhật đúng khoản thu. Kết quả đến muộn không làm sống lại yêu cầu thanh toán đã đóng.
- [x] Khi mất kết quả sau khi Payment đã áp dụng thay đổi, Booking xác minh hoặc nhận lại kết quả cũ và tiếp tục đúng bước. Đổi chuyến, hủy chuyến và bước bù không lặp lại phần đã hoàn tất.
- [x] Khi hết lượt thử, nhân viên có quyền nhận cảnh báo và xử lý đúng bước lỗi. Người chỉ có quyền xem không thể thử lại. Khách không thấy chi tiết lỗi nội bộ. Khi phục hồi, cảnh báo đồng bộ trên đơn biến mất.

## Ngoài phạm vi

- Chuyển thống kê Dashboard, xử lý ảnh sau tải lên, tạo QR hoặc khởi tạo hoàn tiền sang Kafka.
- Tạo trang quản lý email hoặc trang theo dõi đồng bộ riêng. Thay đổi chính sách xác thực, quy tắc giữ chỗ, thu tiền, hoàn tiền hoặc quyền sở hữu dữ liệu.
- Thay thế toàn bộ gRPC, bộ lập lịch, Redis Pub/Sub, SSE hoặc cơ chế điều phối Saga.

## Ghi chú

Spec này thay đổi cách chuyển giao tác vụ trong [trợ lý AI](ai-agent.md), [gửi email và thử lại](retry-and-outbox.md) và [Booking Saga](booking-sagas.md). Các quy tắc nghiệp vụ còn lại của từng luồng tiếp tục áp dụng. Các ô nghiệm thu chỉ được đánh dấu sau khi kiểm chứng hành vi thực tế.

## Câu hỏi nghiệp vụ còn mở

Không còn sau bốn vòng thống nhất phạm vi và hành vi.
