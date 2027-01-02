# Dùng một đường chuyển giao cho mỗi tác vụ bất đồng bộ

Áp dụng [quy ước Kafka](0006-kafka-messaging.md) cho đồng bộ kiến thức AI, gửi email tài khoản, đặt tour, thanh toán, điều hành chuyến và đồng bộ khoản thu giữa Booking và Payment. Sau khi xác minh các bên phụ thuộc, loại bỏ đường gọi gRPC thực hiện cùng tác vụ để tránh xử lý hai lần khi Kafka phục hồi. Khi Kafka gián đoạn, Outbox giữ yêu cầu để chuyển lại qua Kafka theo chính sách thử lại của từng nghiệp vụ.

Các service dùng hạ tầng chung để thử lại, chống xử lý trùng và phát lại thông điệp. Giữ gRPC cho truy vấn và thao tác cần kết quả ngay, gồm khởi tạo yêu cầu hoàn tiền. Tác vụ theo thời gian vẫn dùng bộ lập lịch và cập nhật trực tiếp tới trình duyệt vẫn dùng Redis Pub/Sub cùng SSE.

## Đồng bộ nguồn kiến thức

Khi tour hoặc trang nội dung được công khai hay cập nhật công khai, sự kiện mang định danh nguồn và phiên bản. AI Agent lấy bản mới nhất qua gRPC để tránh lập chỉ mục từ nội dung cũ khi sự kiện đến muộn. Bỏ qua bản nháp. Giá, chỗ và lịch khởi hành được tra cứu trực tiếp từ Booking theo [ADR 0015](0015-tour-assistant.md).

AI Agent gom thay đổi của cùng nguồn trong 30 giây và chỉ tạo embedding cho đoạn thay đổi. Khi nguồn bị ẩn hoặc xóa, loại ngay khỏi kết quả truy xuất, không chờ hết 30 giây. Đồng bộ giữ nguyên lựa chọn bật hoặc tắt của quản trị viên và áp dụng chính sách hiện hành cho nguồn mới.

Lỗi tạo embedding không làm mất thay đổi đã lưu trên website. Tạm loại phiên bản lỗi thời khỏi truy xuất và cho phép trợ lý tra cứu tour trực tiếp. Khi hết lượt thử lại, chuyển thông điệp vào DLQ và hiển thị lỗi kèm thao tác thử lại trên màn hình kho kiến thức.

Giữ đồng bộ thủ công và đối chiếu toàn bộ nguồn mỗi 24 giờ theo mặc định, cho phép cấu hình chu kỳ qua biến môi trường. Hai cơ chế này giúp khôi phục dữ liệu bị bỏ sót hoặc cập nhật chỉ mục khi đổi mô hình embedding.

## Gửi email

Identity và Booking lưu yêu cầu gửi thư cùng nghiệp vụ và chuyển lệnh `email.send` qua Outbox. Kafka chỉ mang mã yêu cầu, service nguồn, loại thư và mã tiến trình để tránh lưu liên kết xác thực và nội dung nhạy cảm trong thông điệp hoặc DLQ. Trước mỗi lần gửi, kể cả khi thử lại hoặc phát lại, Notification gọi gRPC tới service nguồn để kiểm tra hiệu lực và lấy nội dung. Nếu không kiểm tra được thì chờ thử lại. Bỏ qua thư đã mất hiệu lực, chẳng hạn lời nhắc cho đơn đã thanh toán hoặc thông báo điểm hẹn đã bị thay thế.

Notification chịu trách nhiệm gửi qua Resend, thử lại, lưu lịch sử xử lý bền vững và phát kết quả qua `email.delivery-result`. Service nguồn cập nhật trạng thái theo đúng mã yêu cầu. Chỉ ghi nhận đã gửi khi nhà cung cấp xác nhận tiếp nhận. Nếu đã ghi nhận thành công mà mất phản hồi, chỉ phát lại kết quả. Khi chưa rõ kết quả, đối chiếu hoặc thử lại với cùng khóa và nội dung trong thời hạn nhà cung cấp bảo đảm chống trùng. Chỉ thao tác gửi lại chủ động mới tạo yêu cầu và khóa mới.

Giữ [chính sách email tài khoản](../specs/retry-and-outbox.md#email-tài-khoản) và [quy tắc gửi lại](0003-account-email-outbox.md). Thời gian chờ Kafka tính vào giới hạn 15 phút để bắt đầu gửi. Liên kết có hiệu lực 30 phút từ lần gửi đầu tiên. Các màn hình nghiệp vụ hiện có tiếp tục hiển thị trạng thái gửi thư.

## Điều chỉnh khoản thu

Quyết định này thay đổi cách chuyển lệnh điều chỉnh khoản thu trong [ADR 0013](0013-booking-sagas.md). Booking vẫn điều phối Saga. Cả bước chính và bước bù điều chỉnh khoản thu đều gửi lệnh qua Kafka Outbox và chờ kết quả từ Payment. Luồng ngoài Saga cũng dùng cơ chế này thay cho hàng đợi `booking_payment_revisions` và `syncRevisions()`. Tạo QR, khởi tạo yêu cầu hoàn tiền và truy vấn cần kết quả ngay vẫn dùng gRPC.

Phạm vi gồm thay đổi tổng tiền, rút ngắn hạn giữ chỗ, đóng yêu cầu thanh toán khi khách yêu cầu hủy, hủy đơn, hết hạn giữ chỗ, đổi chuyến và cập nhật khoản thu sau thay đổi hoàn tiền. Mỗi lệnh có khóa chống trùng và số thứ tự tăng dần theo đơn. Kafka dùng `bookingId` làm khóa phân vùng. Vì hai lệnh liên tiếp có thể thay đổi các trường khác nhau, Payment chờ khôi phục phiên bản còn thiếu và trả lại kết quả đã lưu nếu nhận lệnh đã áp dụng.

Booking lưu thay đổi hợp lệ ngay cả khi Payment gián đoạn. Trong lúc chờ xác nhận, ẩn QR cũ và chặn tạo QR mới. Chỉ mở lại thanh toán khi đã xác nhận đủ các thay đổi và đơn còn đủ điều kiện. Nếu khách chuyển tiền theo QR đã lưu, ghi nhận giao dịch thực tế và kiểm tra trạng thái mới nhất của đơn. Khoản không phù hợp chuyển sang [đối soát](0007-payment-reconciliation.md), không tự xác nhận đơn hay hoàn tiền.

Mất kết nối chưa đủ căn cứ để hoàn tác thay đổi. Giữ quy tắc thử lại, xác minh kết quả và bù của từng Saga. Khi hết lượt thử, chuyển sang trạng thái cần can thiệp và dùng DLQ khi phù hợp. Các màn hình đơn, thanh toán và Saga chỉ hiển thị thông tin đồng bộ khi đang chờ hoặc gặp lỗi. Nhân viên có quyền được xem lỗi và thử lại. Khách chỉ thấy tình trạng nghiệp vụ và hướng dẫn xử lý.
