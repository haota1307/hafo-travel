# Điều phối Saga tại service sở hữu quy trình

Mỗi service sở hữu quy trình khai báo các bước và hành động bù trừ trong code của mình, dùng chung thư viện điều phối ở `server/libs`. Cách này giữ quyết định nghiệp vụ và tiến độ xử lý tại cùng một service, tránh phải đồng bộ quy tắc giữa nhiều bên nhận sự kiện hoặc vận hành thêm một service điều phối trung tâm.

Thư viện lưu tiến độ bền vững để có thể phục hồi sau khi khởi động lại. Một bước có thể trả kết quả ngay hoặc chờ tín hiệu đến một thời hạn xác định. Service tiếp nhận tín hiệu và chuyển kết quả cho thư viện qua lời gọi nội bộ, nên [thiết kế đặt tour dự kiến](../README.md) có thể bổ sung Kafka sau này mà không buộc mọi quy trình phụ thuộc vào Kafka.

Booking dùng PostgreSQL, còn Identity, Media và Audit dùng MongoDB. Thư viện hỗ trợ cả hai qua một giao diện lưu trữ để mỗi service có thể dùng cơ sở dữ liệu của mình. Đổi lại, mọi thay đổi về phục hồi và chống trùng phải được kiểm chứng trên cả hai kho.
