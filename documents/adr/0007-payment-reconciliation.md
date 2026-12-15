# Tách giao dịch nhận tiền khỏi yêu cầu thanh toán

Payment lưu riêng giao dịch nhận tiền và yêu cầu thanh toán trong PostgreSQL vì tiền có thể về sai số tiền, thiếu mã hoặc sau khi yêu cầu đã bị hủy. Cách này cho phép đối soát từng khoản thu mà vẫn giữ được kết quả của yêu cầu và để Booking quyết định việc giữ chỗ.

Một đơn có thể thu cọc và thu phần còn lại riêng, còn một khoản cần thu có thể được cấp lại QR sau khi hết hạn. Vì vậy, bên gọi giữ cùng `collectionId` khi cấp lại QR. Payment chỉ xác nhận thành công một lần cho mỗi khoản cần thu, kể cả khi hai mã khác nhau đều nhận được tiền.

Webhook và tác vụ tra cứu lịch sử có thể cùng phát hiện một giao dịch. Payment dùng ràng buộc duy nhất theo nhà cung cấp và mã giao dịch, đồng thời lưu thay đổi nghiệp vụ và sự kiện chờ phát trong cùng giao dịch PostgreSQL. Đổi lại, Payment phải vận hành Outbox và bên nhận cần nhận diện sự kiện gửi lại theo [quy ước Kafka](0006-kafka-messaging.md).
