# Refactor backend

Status: resolved

## Mục tiêu và phạm vi

### Vấn đề

Người bảo trì khó xác định nơi sửa một quy tắc khi cùng điều kiện xuất hiện ở DTO, service và repository. Chẳng hạn, BFF đã kiểm tra múi giờ khi gia hạn giữ chỗ, còn khi tạo đơn thì Booking mới kiểm tra điều kiện này. Xóa cả hai kiểm tra trong Booking vì thấy chúng giống nhau có thể khiến luồng tạo đơn chấp nhận dữ liệu trước đây bị từ chối.

Regex khó đọc, SQL xen lẫn quyết định nghiệp vụ và service đảm nhận nhiều chức năng cũng khiến người review khó nhận ra thay đổi nào có thể ảnh hưởng đến khách hàng.

### Giải pháp

Rà soát cả tám app gồm BFF, Identity, Audit, Media, Notification, Booking, Payment, AI Agent và toàn bộ thư viện backend. Áp dụng [quy ước backend](../backend.md) để người đọc lần theo một yêu cầu từ đầu vào đến dữ liệu được lưu, nhận ra quy tắc qua tên hàm và biết phạm vi ảnh hưởng trước khi sửa. Chỉ sửa nơi có vấn đề cụ thể.

### Nhu cầu của người dùng và người bảo trì

1. Là người bảo trì, tôi muốn tìm được nơi tiếp nhận yêu cầu, quyết định nghiệp vụ và truy vấn dữ liệu để sửa đúng tầng.
2. Là lập trình viên backend, tôi muốn tìm các thành phần theo cùng quy ước giữa các module để có thể đọc một module chưa quen.
3. Là người bảo trì Booking, tôi muốn các nhóm chức năng độc lập có trách nhiệm rõ ràng để thay đổi một luồng mà không phải đọc toàn bộ service.
4. Là người review, tôi muốn hiểu ý nghĩa của điều kiện phức tạp và giá trị cố định để nhận ra khi một quy tắc bị thay đổi.
5. Là lập trình viên backend, tôi muốn dùng hàm chuẩn khi nó kiểm tra đúng định dạng để tránh tự duy trì regex khó đọc.
6. Là người bảo trì BFF, tôi muốn biết DTO và pipe đã kiểm tra những gì để loại bỏ validation lặp mà vẫn giữ phản hồi lỗi.
7. Là người bảo trì service, tôi muốn biết những RPC nào có thể được gọi trực tiếp để tránh bỏ sót kiểm tra đầu vào.
8. Là nhân viên bán tour, tôi muốn tạo đơn và gia hạn với cùng quy tắc về **Hạn giữ chỗ** như trước để không làm thay đổi thời gian giữ chỗ của khách.
9. Là nhân viên điều hành, tôi muốn **Thông tin tập trung** được kiểm tra nhất quán để giờ hẹn gửi cho khách vẫn đúng định dạng.
10. Là người nhận **Công việc sau chuyến**, tôi muốn nhận đúng lời nhắc cho từng mốc để tránh bỏ việc hoặc nhận thông báo trùng.
11. Là người dùng hộp thông báo, tôi muốn hệ thống bỏ qua sự kiện cũ đã hết thời hạn lưu để thông báo đã xóa không xuất hiện lại.
12. Là người bảo trì thư viện, tôi muốn biết những app nào dùng chung một quy tắc để tránh gộp các xử lý giống nhau về hình thức nhưng khác ý nghĩa.
13. Là người review SQL, tôi muốn thấy rõ điều kiện lọc, khóa và thứ tự ghi để đánh giá tác động của các yêu cầu đồng thời.
14. Là người bảo trì, tôi muốn nhận diện cả những thành phần NestJS gọi gián tiếp để tránh xóa nhầm provider hoặc handler.
15. Là lập trình viên backend, tôi muốn ESLint báo các vi phạm có thể xác định tự động để tập trung review vào nghiệp vụ.
16. Là người nghiệm thu, tôi muốn đối chiếu phản hồi và dữ liệu lưu trước và sau refactor để phân biệt lỗi có sẵn, lỗi mới và phần chưa được kiểm chứng.

## Hành vi mong muốn

### Quyết định triển khai

- Giữ kiến trúc hiện tại. Controller tiếp nhận và chuyển yêu cầu, service điều phối nghiệp vụ, repository truy cập dữ liệu và mapper chọn trường trả về. Tách quy tắc nghiệp vụ độc lập với database khỏi phần kiểm tra định dạng đầu vào. Chỉ tạo thư mục phục vụ trách nhiệm có thật trong module.
- Tách service theo chức năng độc lập. Đặt tên cho điều kiện nghiệp vụ phức tạp và giá trị cố định có ý nghĩa. Giữ điều kiện đơn giản tại chỗ, giảm lồng nhau và bảo toàn thứ tự trả lỗi.
- Chia sẻ logic ở phạm vi hẹp nhất phù hợp với nơi dùng, từ hàm, class, module đến app và thư viện liên app. Chỉ hợp nhất khi ý nghĩa và hành vi trùng nhau.
- Loại bỏ code không dùng, lớp chuyển tiếp và mapping dư sau khi xác minh cả dependency injection, decorator, handler và hình dạng phản hồi.
- Duy trì quy tắc ESLint bắt buộc dấu ngoặc nhọn cho các nhánh điều kiện và vòng lặp, cùng ranh giới module của Nx. Bổ sung kiểm tra còn thiếu cho import, biến không dùng và điều kiện thừa khi có đủ thông tin kiểu. Đánh giá độ dài hàm và số tham số theo trách nhiệm thực tế.

### Đầu vào và nghiệp vụ

- Ưu tiên API JavaScript hoặc Node.js, sau đó đến thư viện hiện có. Cân nhắc thư viện chuyên dụng cho nhóm nhu cầu đủ rộng. Dùng regex khi các lựa chọn trên không phù hợp và đóng gói mẫu phức tạp trong hàm có tên rõ nghĩa.
- Với HTTP, tận dụng DTO và pipe của BFF. Chỉ bỏ kiểm tra lặp khi mọi đường gọi vẫn được kiểm tra đầy đủ và phản hồi lỗi giữ nguyên. Bảo toàn kiểm tra đầu vào cần thiết cho RPC gọi trực tiếp. Service tiếp tục thực thi quy tắc nghiệp vụ.
- Khi tạo đơn, nhân viên có thể để hệ thống xác định **Hạn giữ chỗ**. Khi gia hạn, nhân viên phải cung cấp thời điểm mới. Nếu truyền thời điểm thiếu múi giờ, cả hai luồng đều từ chối. Việc chuyển kiểm tra giữa các tầng phải giữ nguyên phản hồi của từng luồng. Các giới hạn về trạng thái và thời hạn vẫn theo [quản lý đơn đặt tour](dashboard-bookings.md).

### Dữ liệu và giao dịch

- Đưa truy vấn về repository, trình bày SQL dài theo từng mệnh đề và chỉ tách biểu thức thực sự lặp. Giữ nguyên tham số, thứ tự truy vấn, phạm vi giao dịch và khóa.
- Khi nhắc **Công việc sau chuyến**, giữ bước chọn và khóa công việc, cập nhật mốc nhắc và ghi thông báo vào hàng đợi trong cùng giao dịch. Nếu ghi vào hàng đợi thất bại, mốc nhắc không được tăng.
- Khi dọn thông báo hết hạn, service tính mốc thời gian. Việc cập nhật mốc và xóa dữ liệu vẫn phải thành công hoặc hoàn tác cùng nhau.

## Quyền và contract liên quan

Giữ nguyên quyền truy cập, xác thực, HTTP API, proto gRPC, thông điệp Kafka, schema dữ liệu và trách nhiệm của từng app. Giữ nguyên mã lỗi, nội dung phản hồi, dữ liệu ghi, lịch sử và sự kiện phát ra. Khi có nhiều lỗi trên cùng yêu cầu, giữ thứ tự kiểm tra và lỗi được trả về trước.

Giữ cơ chế [chống tạo dữ liệu trùng](../adr/0004-request-retries-and-idempotency.md), [ghi nhật ký cùng giao dịch](../adr/0008-system-audit-logs.md) và [giao nhận qua Kafka](../adr/0010-nestjs-kafka-transport.md).

## Quyết định kiểm thử

Ưu tiên gửi yêu cầu HTTP qua BFF và đọc lại dữ liệu đã lưu trên môi trường thử nghiệm. So sánh cùng đầu vào, quyền, thời điểm và trạng thái ban đầu trước và sau refactor. Kiểm tra kết quả mà bên gọi quan sát được, kể cả lịch sử và thông báo. Tránh ràng buộc test vào tên hàm nội bộ, số lần gọi helper hoặc cách chia file.

### Các trường hợp cần đối chiếu từ bộ test hiện có

| Luồng                                     | Kết quả cần đối chiếu khi sửa phần liên quan                                                                                                                                                                                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Booking qua BFF, tạo đơn và gia hạn       | Tạo đơn không truyền hạn vẫn áp dụng hạn mặc định. Gia hạn thiếu hạn mới bị từ chối. Cả hai luồng từ chối thời điểm thiếu múi giờ. Đối chiếu mã lỗi, hạn thực tế, số chỗ và lịch sử.                                                                                  |
| Booking qua BFF, gia hạn và hết hạn       | Với đơn **Chờ thanh toán** còn hạn và đủ điều kiện, gia hạn đến 23:59 giờ Việt Nam ngày trước ngày khởi hành được chấp nhận. Muộn hơn một giây bị từ chối. Khi thao tác của nhân viên trùng lúc đơn hết hạn, đối chiếu trạng thái cuối, số chỗ và số lần ghi lịch sử. |
| Điều hành chuyến qua BFF                  | Đối chiếu giờ tập trung hợp lệ và sai định dạng. Khi không thể ghi nhật ký, kiểm tra thông tin và lịch sử chuyến vẫn như trước yêu cầu.                                                                                                                               |
| Booking và Notification qua hộp thông báo | Dùng đồng hồ thử nghiệm hiện có để đối chiếu người nhận và các mốc sắp đến hạn, đến hạn, quá hạn. Kiểm tra thông báo trước và sau hạn lưu, kể cả khi xử lý lại sự kiện cũ.                                                                                            |

### Khi HTTP chưa bao quát

Chỉ bổ sung kiểm thử riêng cho phần hành vi còn thiếu. Với gRPC, gửi trực tiếp dữ liệu không qua pipe HTTP nếu có đường gọi như vậy. Với Kafka và tác vụ nền, kiểm tra kết quả đã lưu khi giao lại sự kiện, xử lý đồng thời hoặc gặp lỗi giữa giao dịch. Với thư viện, gọi API công khai bằng dữ liệu hợp lệ và các trường hợp biên. Tận dụng bộ test sẵn có của từng app hoặc thư viện bị ảnh hưởng.

## Ngoài phạm vi

Thay đổi frontend, kiến trúc, nghiệp vụ, quyền, contract hoặc mô hình dữ liệu đều nằm ngoài đợt này. Ghi riêng lỗi phát hiện thêm cùng điều kiện tái hiện và tác động đã xác minh. Không tự sửa lỗi đó trong cùng thay đổi refactor.

## Tiêu chí nghiệm thu

- [x] Có kết quả rà soát cho cả tám app và các thư viện, nêu vấn đề đã xử lý và phát hiện còn lại. Phần đã phù hợp có thể giữ nguyên.
- [x] Các thay đổi tuân theo quy ước backend về trách nhiệm từng tầng, cấu trúc module, phạm vi dùng chung, cách trình bày SQL và loại bỏ code dư.
- [x] Khi thay validator hoặc regex, đối chiếu cả giá trị hợp lệ và không hợp lệ. Ví dụ, giờ tập trung chấp nhận `08:05` và từ chối `0805`.
- [x] Với cùng dữ liệu tạo đơn và gia hạn, kết quả HTTP, lỗi và trạng thái đơn khớp với trước refactor khi bỏ trống hạn, thiếu múi giờ, dùng hạn hợp lệ hoặc vượt mốc cho phép.
- [x] Khi bỏ validation lặp, có bằng chứng cho từng đường gọi liên quan, gồm cả RPC gọi trực tiếp nếu có. Yêu cầu bị từ chối không gây thêm thay đổi dữ liệu.
- [x] Với các giao dịch bị sửa, kiểm tra cả thành công và hoàn tác. Đối chiếu hành vi khi nhiều tiến trình cùng xử lý bản ghi có khóa.
- [x] ESLint giữ quy tắc bắt buộc dấu ngoặc và ranh giới module của Nx, phát hiện import, biến không dùng và điều kiện thừa khi đủ thông tin kiểu. Không áp giới hạn cứng về số dòng, số tham số hoặc cấm regex.
- [x] Các luồng đã sửa có kết quả kiểm tra HTTP và dữ liệu lưu thực tế khi có thể quan sát qua BFF. Kiểm thử riêng chỉ bổ sung cho phần HTTP chưa bao quát. Logic phức tạp dễ thay đổi có ca hồi quy phù hợp.
- [x] Formatter, lint, test liên quan và build các app bị ảnh hưởng đều đạt. Báo rõ ca bị bỏ qua hoặc chưa chạy được. Rà diff để xác nhận quyền, contract và schema không thay đổi.
- [x] [Tài liệu backend](../backend.md) phản ánh các quy ước đã chốt. Kết quả bàn giao tách riêng các lỗi và vấn đề kiến trúc nằm ngoài phạm vi.

## Ghi chú nghiệm thu

[Ticket 17](../.scratch/backend-refactor/issues/17-nghiem-thu-toan-backend.md) ghi phạm vi rà soát từng app, thư viện, kết quả kiểm thử và các giới hạn xác minh.

Các luồng trên là ví dụ để đối chiếu khi thay đổi phần liên quan. Phạm vi rà soát vẫn bao gồm cả tám app và các thư viện. Nếu thiếu PostgreSQL, MongoDB hoặc Kafka thử nghiệm khiến một bộ test tự bỏ qua, ghi rõ hành vi chưa xác minh trong kết quả bàn giao.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi nghiệp vụ cho phạm vi refactor này.
