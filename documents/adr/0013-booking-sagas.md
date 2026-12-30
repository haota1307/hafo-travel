# Booking điều phối năm quy trình liên quan đến đơn đặt tour

Khách có thể đóng trình duyệt sau khi tạo đơn nhưng trước khi gửi yêu cầu thanh toán. Booking cũng có thể mất phản hồi sau khi Payment đã ghi nhận giao dịch. Vì Booking quyết định hiệu lực của đơn và chỗ trên chuyến, Booking sẽ dùng [thư viện Saga hiện có](0005-saga-orchestration.md) để lưu tiến độ và tiếp tục xử lý năm quy trình sau.

| Saga                           | Phạm vi                                                  |
| ------------------------------ | -------------------------------------------------------- |
| `BookingCheckoutSaga`          | Đặt tour, giữ chỗ và yêu cầu thanh toán                  |
| `BookingPaymentSettlementSaga` | Xử lý kết quả chuyển khoản, kể cả khi đã hết hạn giữ chỗ |
| `DepartureCancellationSaga`    | Hủy chuyến và theo dõi từng đơn bị ảnh hưởng             |
| `BookingDepartureChangeSaga`   | Đổi chuyến và xử lý chênh lệch giá                       |
| `BookingRefundSaga`            | Ghi nhận hoàn tiền thủ công                              |

## Ranh giới trách nhiệm

Khách gửi yêu cầu đặt tour kèm lựa chọn thanh toán. Booking chủ động tạo yêu cầu thanh toán và tiếp tục điều phối ngay cả khi khách đóng trình duyệt. Đơn đủ điều kiện xác nhận ngay với giá trị 0 đồng vẫn [bỏ qua thanh toán](../specs/customer-bookings.md). Khách vẫn có thể xem, cấp lại QR và tiếp tục thanh toán. Giữ nguyên chính sách nghiệp vụ, ưu tiên tương thích với trải nghiệm và hợp đồng API hiện có.

Payment quản lý [giao dịch nhận tiền, khoản thu và đối soát](0007-payment-reconciliation.md) cùng các phiếu hoàn tiền. Nhân viên vẫn trả tiền bên ngoài hệ thống. Media quản lý chứng từ và Notification gửi thông báo. Mỗi service ghi dữ liệu trong giao dịch cục bộ, dùng gRPC cho lệnh và truy vấn, [Kafka và Outbox](0006-kafka-messaging.md) cho các sự kiện cần chuyển đi bền vững.

## Khi nào từng quy trình kết thúc

**Đặt tour.** Booking theo dõi đơn trong suốt thời gian giữ chỗ. Nếu Payment tạm ngừng hoạt động, khách vẫn nhận mã đơn, thấy trạng thái đang tạo thanh toán và có thể chủ động thử lại. Backend tự thử lại trong hạn giữ chỗ ban đầu. Khi khoản cọc hoặc toàn bộ tiền đã được ghi nhận và đơn được xác nhận, hoặc khi nhân viên xác nhận đơn, Saga kết thúc. Các khoản thu bổ sung được xử lý riêng. Nếu hết hạn giữ chỗ mà đơn vẫn chờ thanh toán, Booking hủy đơn và trả chỗ. Hết hạn QR riêng lẻ không làm mất chỗ.

**Chuyển khoản.** Nếu đơn đã hủy trước khi Booking nhận được kết quả, kể cả khi ngân hàng ghi nhận tiền đúng hạn, Booking giữ nguyên kết quả hủy vì chỗ có thể đã được bán lại. Payment giữ giao dịch thực nhận, gỡ liên kết với yêu cầu thanh toán nếu đã ghép và đưa giao dịch vào diện cần đối soát. Saga kết thúc khi hai bên đã đồng bộ và yêu cầu thông báo cho nhân viên đã được lưu. Nhân viên xử lý khoản tiền riêng, hệ thống không tự hoàn tiền hoặc khôi phục chỗ.

**Hủy chuyến.** Saga cha đóng bán, ghi nhận các đơn bị ảnh hưởng và tổng hợp kết quả của các Saga con theo từng đơn. Các đơn được xử lý song song có giới hạn và thử lại độc lập. Lỗi ở một đơn không mở lại chuyến. Saga cha kết thúc khi đã phân loại các đơn, hủy các đơn giữ chỗ chưa thu tiền, đồng bộ yêu cầu thanh toán và lưu các công việc cùng thông báo cần gửi. Khách có thể quyết định sau. Khi đó, đổi chuyến hoặc hoàn tiền sẽ khởi tạo Saga riêng. [Tiến độ giải quyết quyền lợi từng đơn](0012-departure-operation-status.md) vẫn được theo dõi sau khi Saga cha kết thúc.

**Đổi chuyến.** Booking kiểm tra điều kiện, chuyển chỗ và cập nhật giá trong cùng giao dịch cục bộ. Saga đồng bộ thay đổi với Payment và cập nhật khoản phải thu hoặc phải hoàn trước khi kết thúc. Nếu đồng bộ gặp lỗi tạm thời, Saga thử lại và giữ nguyên chuyến mới vì chỗ cũ có thể đã được bán. Việc thực thu hoặc thực hoàn diễn ra riêng.

**Hoàn tiền.** Phiếu đã lưu tại Payment là căn cứ phục hồi đến khi Booking ghi nhận đúng khoản hoàn. Nếu mất phản hồi, Saga tra lại phiếu và dùng cùng khóa khi gửi lại yêu cầu để tránh lập trùng. Lỗi đồng bộ được thử lại. Nhân viên có thể bổ sung chứng từ sau nếu Media gặp lỗi. Cả hai sự cố đều không làm mất hiệu lực của phiếu hoàn tiền hợp lệ.

Với cả năm quy trình, trách nhiệm gửi thông báo được bàn giao khi yêu cầu đã lưu bền vững trong Outbox. Notification tiếp tục gửi và thử lại độc lập. Lỗi chuyển phát không đảo ngược kết quả nghiệp vụ.

## Thư viện dùng chung và phục hồi

Booking định nghĩa năm quy trình và cung cấp mã tham chiếu nghiệp vụ. Thư viện `@common/saga-orchestration` hỗ trợ cả PostgreSQL và MongoDB, quản lý liên kết cha con, giới hạn xử lý đồng thời và cho phép thử lại thủ công các bước đồng bộ an toàn. Thư viện lưu lịch sử từng bước cùng lỗi đã loại bỏ thông tin nhạy cảm, hỗ trợ tra cứu theo tham chiếu, lọc, phân trang và thống kê trạng thái. Các quy tắc về đơn, chuyến và tiền thuộc về service nghiệp vụ.

Với lỗi tạm thời, Saga [thử lại có chống trùng](0004-request-retries-and-idempotency.md) khi biết bước đó chưa thực hiện. Nếu mất phản hồi, Saga xác minh kết quả trước khi thử lại hoặc bù trừ. Khi nghiệp vụ bị từ chối dứt khoát, Saga chỉ bù các bước có thể đảo ngược an toàn. Việc bù trừ phải bảo toàn dấu vết tiền thực nhận và thực trả.

Chỉ Saga tự thử lại các lệnh do mình điều phối. Thời gian chờ tăng dần, tối đa 60 giây giữa hai lần thử. Khi tạo yêu cầu thanh toán cho đơn đang giữ chỗ, Saga có thể thử lại đến hạn giữ chỗ. Mỗi bước đồng bộ thanh toán, hủy chuyến, đổi chuyến hoặc hoàn tiền được thử tối đa 10 lần. Mỗi bước bù được thử tối đa 5 lần. Các giới hạn tính cả lần đầu.

Mỗi instance Booking quét mỗi giây, lấy tối đa 50 Saga đến hạn mỗi lượt và xử lý đồng thời tối đa 10 Saga. Trong giới hạn này, mỗi chuyến bị hủy được chạy đồng thời tối đa 5 Saga con trên mỗi instance để tránh dồn tải lên Payment và PostgreSQL. Worker giữ quyền xử lý trong 30 giây và giới hạn mỗi lần gọi gRPC ở 10 giây. Các thông số kỹ thuật và số lần thử có thể cấu hình qua `.env`. Khi khởi động lại hoặc chuyển việc sang instance khác, worker tiếp tục từ tiến độ đã lưu, giữ nguyên thời hạn nghiệp vụ và xác minh các lệnh chưa rõ kết quả.

Booking kiểm soát xung đột tại từng thao tác để đơn vẫn có thể được xử lý trong lúc chờ khách trả tiền. Chỉ một trong hai yêu cầu đổi chuyến đồng thời được thành công. Booking tạm chặn yêu cầu thanh toán mới trong lúc đồng bộ đổi chuyến và kiểm tra lại hiệu lực đơn trước khi xác nhận. Payment khóa và kiểm tra hạn mức khi hoàn tiền. Yêu cầu tạo thanh toán trùng trả lại kết quả đã lưu, sự kiện Kafka trùng chỉ được áp dụng một lần.

## Thay thế cơ chế điều phối cũ

Dự án chưa triển khai trên môi trường production và chưa có đơn đặt tour thực tế tại thời điểm ra quyết định. Booking dùng Saga trực tiếp cho cả năm quy trình, không thêm cờ bật tắt theo từng nghiệp vụ. Mỗi thao tác chỉ có một cơ chế điều phối. Giữ nguyên dữ liệu và lịch sử hiện có, không chuyển hàng loạt đơn thử nghiệm thành Saga. Các thao tác mới trên đơn cũ thuộc phạm vi trên vẫn dùng Saga. Khi xử lý công việc còn dang dở, tránh phát lại lệnh thu hoặc hoàn tiền.

Frontend bỏ lời gọi tự tạo yêu cầu thanh toán sau khi đặt tour. Booking kết thúc giao dịch cục bộ trước khi gọi Payment. Với các tác vụ Saga đã tiếp quản, loại bỏ đường đồng bộ qua `booking_payment_revisions` và `syncRevisions()` cùng phần xử lý trùng trong `BookingHoldExpiryService`. Các tác vụ ngoài phạm vi Saga, gồm xử lý hết hạn yêu cầu của khách, vẫn hoạt động.

Giữ consumer Kafka nhận sự kiện Payment để chuyển kết quả cho Saga, worker xử lý hết hạn yêu cầu thanh toán, các Outbox của Payment, email, thông báo và kiểm toán. Kết hợp khóa của Saga với cơ chế chống trùng tại service nhận lệnh.

## Can thiệp của quản trị viên

Khi hết lượt thử mà vẫn cần xử lý, bù trừ thất bại hoặc không thể xác minh kết quả tài chính, hệ thống gửi thông báo trong ứng dụng theo thời gian thực cho người có quyền xử lý, kèm liên kết tới lần chạy. Việc thử lại thông thường, thử lại thành công và chờ khách thanh toán không phát sinh cảnh báo.

Trang **Quản lý Saga** tại `/dashboard/sagas` thuộc nhóm **Quản trị**. Bốn thẻ thống kê hiển thị số lần chạy đang xử lý, đang chờ, cần can thiệp và đã hoàn thành. Bảng dùng chung của dashboard ưu tiên các lần chạy cần can thiệp, hiển thị nghiệp vụ, mã tham chiếu, bước hiện tại, trạng thái, số lần thử và thời điểm cập nhật. Người dùng có thể tìm theo mã Saga, đơn, chuyến hoặc thanh toán và lọc theo nghiệp vụ, trạng thái, khoảng thời gian.

Liên kết trực tiếp hoặc thao tác chọn một dòng mở `DashboardSheet` với tiến trình, lịch sử can thiệp và thao tác được phép. Chi tiết hủy chuyến hiển thị thêm tiến độ các Saga con và liên kết tới từng đơn. Các trang đơn đặt tour, điều hành chuyến, thanh toán và hoàn tiền chỉ hiện thông tin đồng bộ hoặc cảnh báo khi cần. Người có quyền có thể mở chi tiết Saga. Khách chỉ thấy tình trạng nghiệp vụ và hướng dẫn xử lý.

Trang quản lý Saga phân tách ba quyền và vẫn kiểm tra quyền nghiệp vụ tương ứng với dữ liệu thanh toán, hoàn tiền.

| Quyền          | Thao tác                                                                                            |
| -------------- | --------------------------------------------------------------------------------------------------- |
| `SAGA_READ`    | Lọc danh sách, xem chi tiết, lịch sử từng bước, lỗi và số lần thử                                   |
| `SAGA_RETRY`   | Thử lại bước đồng bộ an toàn hoặc bước bù đã thất bại                                               |
| `SAGA_RESOLVE` | Kiểm tra kết quả tại service sở hữu dữ liệu và xác nhận thành công hoặc thất bại sau khi kiểm chứng |

Mỗi lần can thiệp phải có lý do và được ghi vào nhật ký kiểm toán. Quản trị viên không được sửa trực tiếp dữ liệu Saga, bỏ qua bước, ép toàn bộ quy trình thành công hoặc tạo lại giao dịch tài chính chưa xác minh.

Mặc định lưu lịch sử Saga trong 90 ngày sau khi kết thúc, có thể cấu hình qua `.env`. Giữ các lần chạy còn dang dở hoặc chờ can thiệp đến khi xử lý xong. Chỉ lưu dữ liệu cần cho việc phục hồi và xác minh, tránh sao chép chứng từ và thông tin cá nhân. Nhật ký kiểm toán và giao dịch tài chính giữ chính sách lưu trữ riêng.
