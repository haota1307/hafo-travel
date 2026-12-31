# Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi

Status: `ready-for-agent`

Type: `enhancement`

## Mục tiêu và phạm vi

### Vấn đề của khách hàng

Hiện mục **Hành trình** đưa khách về khối nổi bật trên trang chủ. Khối này nhận toàn bộ hành trình đã đăng theo ngôn ngữ đang xem. Khi số lượng tour tăng, khách phải mở từng tour để đối chiếu lịch, giá và chỗ trống.

Khách cũng chưa có nơi đọc đánh giá gắn với đơn đã xác minh. Sau chuyến đi, người đặt tour nhận được thư cảm ơn nhưng chưa thể chia sẻ trải nghiệm với những khách đang cân nhắc hành trình đó.

### Giải pháp

Trang chủ giới thiệu tối đa sáu hành trình. Từ trang danh sách riêng, khách tìm theo điểm đến, lọc các chuyến phù hợp, so sánh giá và đánh giá rồi mở chi tiết với chuyến đã chọn sẵn. Sau khi nhân viên xác nhận kết thúc chuyến, chủ đơn đủ điều kiện có thể viết đánh giá từ **Tour đã đặt**. Nhân viên quản lý điểm đến, chọn tour nổi bật, phản hồi và kiểm duyệt đánh giá trên Dashboard.

Phạm vi gồm năm phần dùng dữ liệu thật trên website VI/EN và Dashboard. Các phần này dùng chung [hành trình và lịch khởi hành](tours-and-departures.md), [nội dung website](website-content.md), [đơn đặt tour của khách](customer-bookings.md), [điều hành chuyến](departure-operations.md) và [thông báo trong ứng dụng](in-app-notifications.md).

## Nhu cầu người dùng

1. Là khách, tôi muốn vào danh sách từ menu hoặc trang chủ để tìm tour mà không phải cuộn qua tất cả hành trình.
2. Là khách, tôi muốn gõ tên không dấu và nhận gợi ý để tìm đúng địa điểm hoặc tour.
3. Là khách, tôi muốn chọn nhiều điểm đến để tìm cả hành trình đi qua nhiều nơi.
4. Là khách, tôi muốn kết hợp ngày đi, thời lượng, ngân sách, số sao và chỗ trống để so sánh các lựa chọn phù hợp.
5. Là khách, tôi muốn mỗi tour chỉ xuất hiện một lần để dễ so sánh dù có nhiều ngày đi.
6. Là khách, tôi muốn xem giá thấp nhất trong các chuyến phù hợp và mở chi tiết với chuyến phù hợp được chọn sẵn để tránh phải lọc lại.
7. Là khách, tôi muốn sắp xếp toàn bộ kết quả theo giá, đánh giá hoặc lịch gần nhất để tìm lựa chọn ưu tiên ngay ở trang đầu.
8. Là khách dùng điện thoại, tôi muốn mở bộ lọc trong ngăn trượt và gỡ từng điều kiện để dễ điều chỉnh khi ít kết quả.
9. Là khách, tôi muốn chia sẻ đường dẫn và quay lại đúng trang kết quả để cùng người đi chung cân nhắc các lựa chọn.
10. Là khách, tôi muốn thấy cách liên hệ khi tour chưa có lịch để hỏi về chuyến đi dự kiến.
11. Là khách, tôi muốn xem điểm trung bình, phân bố sao và số lượt đánh giá để biết có bao nhiêu người đóng góp vào kết quả.
12. Là khách, tôi muốn lọc nhận xét theo sao, xem ảnh lớn và đọc phản hồi của đơn vị tổ chức để hình dung trải nghiệm thực tế.
13. Là khách chuyển giữa VI và EN, tôi muốn xem cùng tập đánh giá để đối chiếu thông tin của một hành trình.
14. Là chủ đơn, tôi muốn nhận lời mời qua thư cảm ơn và thông báo trên website để mở đúng đơn sau chuyến đi.
15. Là người đặt hộ, tôi muốn đánh giá thay đoàn khi có hành khách trong đơn đã tham gia để chia sẻ trải nghiệm của đoàn.
16. Là khách đi cùng một tour nhiều lần, tôi muốn đánh giá từng chuyến riêng để phản ánh trải nghiệm mỗi lần đi.
17. Là chủ đơn cũ, tôi muốn mở lại **Tour đã đặt** để đánh giá chuyến đủ điều kiện dù đã kết thúc từ lâu.
18. Là người viết đánh giá, tôi muốn chấm sao, tùy chọn viết nhận xét và tải ảnh để chia sẻ ở mức chi tiết mong muốn.
19. Là người viết đánh giá, tôi muốn website che một phần họ tên và giữ kín thông tin liên hệ để bảo vệ thông tin cá nhân.
20. Là người viết đánh giá, tôi muốn xem lại, sửa hoặc xóa bài của mình để quản lý nội dung đã chia sẻ.
21. Là người có bài bị ẩn, tôi muốn biết lý do để sửa nội dung và gửi lại cho nhân viên xem xét.
22. Là nhân viên, tôi muốn quản lý điểm đến dùng chung bằng hai ngôn ngữ để các tour cùng địa điểm được tìm thấy nhất quán.
23. Là nhân viên, tôi muốn rà soát những địa điểm cũ chưa xác định được để tránh gán nhầm điểm đến hoặc làm mất nội dung đã đăng.
24. Là người biên tập, tôi muốn chọn và sắp thứ tự tối đa sáu tour trên trang chủ để giới thiệu những hành trình ưu tiên.
25. Là nhân viên phụ trách đánh giá, tôi muốn lọc bài và xem thống kê để nhận diện các phản hồi cần xử lý.
26. Là nhân viên có quyền phản hồi, tôi muốn xem đơn liên quan để trả lời công khai đúng hoàn cảnh của khách.
27. Là người kiểm duyệt, tôi muốn ghi lý do ẩn bài và xem xét nội dung đã sửa để quyết định khi nào có thể hiện lại.
28. Là người điều hành, tôi muốn hệ thống xét lại tư cách đánh giá sau khi sửa điểm danh để điểm công khai phản ánh đúng các đơn đủ điều kiện.

## Hành vi mong muốn

### 1. Quản lý danh mục điểm đến

- Dashboard có một trang **Quản lý danh mục** dùng bố cục tab như **Cài đặt website**. Phạm vi hiện tại chỉ có tab **Điểm đến**. Nhân viên tìm kiếm, thêm, sửa, xóa và quản lý trạng thái hoạt động. Mỗi điểm đến có tên VI/EN, ảnh đại diện và mô tả.
- Khi tạo hoặc sửa hành trình, nhân viên chọn một hoặc nhiều điểm đến. Một tour Đà Nẵng – Hội An – Huế xuất hiện khi lọc theo bất kỳ điểm nào trong ba điểm đó. Không cho xóa điểm đến đang được hành trình sử dụng. Khi bị chặn, báo lý do và giữ nguyên liên kết.
- Trong menu từng hành trình, nhân viên có quyền sửa chọn **Chỉnh sửa thông tin** để mở khung bên phải dùng chung biểu mẫu với **Thêm hành trình**. Có thể chỉnh tên, điểm đến, nhãn địa điểm hiển thị và số ngày theo VI hoặc EN. Gợi ý nhãn theo ngôn ngữ nội dung khi chọn điểm đến, giữ nhãn đã tùy chỉnh. **Biên tập nội dung** mở trình biên tập trang hiện có.
- Lưu thay đổi chỉ cập nhật bản nháp của ngôn ngữ đang chọn. Giữ các khối nội dung, ảnh, tiêu đề thẻ tùy chỉnh và bản đã đăng. Khi đổi ngôn ngữ có sửa đổi chưa lưu, cần xác nhận trước khi bỏ thay đổi.
- Với tour cũ, giữ nội dung đã đăng, bản nháp, nhãn địa điểm và URL. Tự liên kết khi có thể xác định duy nhất điểm đến tương ứng. Để nhân viên xử lý trường hợp mơ hồ hoặc chưa khớp. Tour vẫn xuất hiện trong danh sách và có thể tìm theo văn bản hiện có trong lúc chờ chuẩn hóa.

### 2. Trang tìm kiếm và lọc hành trình

Menu **Hành trình**, nút **Khám phá hành trình** trên desktop và mobile, cùng các liên kết xem toàn bộ tour dẫn đến `/{locale}/retreats`. Trang chi tiết tiếp tục dùng [URL đã đăng của hành trình](tours-and-departures.md). Chỉ hiển thị tour đã đăng ở ngôn ngữ đang xem và chưa bị xóa.

#### Tìm kiếm và trình bày

- Banner có tiêu đề và thanh tìm kiếm. Khi khách nhập, gợi ý tên tour và điểm đến. Tìm được cả chữ có dấu và không dấu.
- Bộ lọc nằm ngang dưới banner. Trên điện thoại khách mở bộ lọc trong ngăn trượt (Drawer). Hiển thị tổng số tour khớp, từng điều kiện dưới dạng thẻ có thể gỡ riêng và nút xóa tất cả.
- Đường dẫn lưu từ khóa, điều kiện lọc, cách sắp xếp và trang hiện tại để có thể tải lại, chia sẻ và quay lại từ trang chi tiết.
- Hiển thị khung chờ (Skeleton) khi đang tải. Nếu không có kết quả, gợi ý nới điều kiện. Nếu tải lỗi, giữ bộ lọc và cho thử lại, tránh báo nhầm là không có tour.
- Mỗi trang tối đa 12 tour. Lưới hiển thị 3 cột trên desktop, 2 trên tablet và 1 trên mobile. Thẻ dọc dùng kiểu chữ, màu sắc và hiệu ứng hiện có của website. Thẻ gồm ảnh đại diện, điểm trung bình và lượt đánh giá, tên tour, điểm đến, thời lượng, ngày khởi hành, giá từ theo khách và nút **Xem hành trình**.

#### Quy tắc trả kết quả

| Điều kiện            | Cách áp dụng                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| Từ khóa              | Tìm theo tên hành trình hoặc điểm đến.                                                                  |
| Điểm đến             | Khớp ít nhất một trong các điểm đã chọn. Mỗi tour chỉ xuất hiện một lần.                                |
| Ngày đi              | Lọc theo ngày khởi hành trong khoảng khách chọn.                                                        |
| Thời lượng           | Lọc theo số ngày của hành trình.                                                                        |
| Mức giá              | Dùng giá người lớn của chuyến, tính bằng VND.                                                           |
| Đánh giá             | Lọc theo điểm trung bình từ đánh giá công khai. Tour chưa có đánh giá không có điểm để khớp bộ lọc sao. |
| Chỉ xem tour còn chỗ | Yêu cầu chuyến còn ít nhất một chỗ theo dữ liệu giữ chỗ và đặt tour hiện hành.                          |

Backend lọc trên toàn bộ danh sách trước khi sắp xếp và phân trang. Áp dụng các nhóm điều kiện đồng thời. Một chuyến phải tự thỏa tất cả điều kiện về ngày, giá và chỗ còn lại. Chỉ xét chuyến công khai, đang mở, chưa bị xóa và chưa qua ngày theo giờ Việt Nam.

Ví dụ, tour có chuyến 10/03 giá 3 triệu đã hết chỗ và chuyến 20/03 giá 5 triệu còn 10 chỗ. Khi khách chọn tháng 3, dưới 4 triệu và còn chỗ, tour bị loại. Nếu bỏ giới hạn giá, thẻ hiển thị giá từ 5 triệu và mở chi tiết với chuyến 20/03 được chọn.

- Giá **Từ** là giá người lớn thấp nhất trong các chuyến khớp. Ngày trên thẻ phải thuộc một chuyến khớp. Khi khách bấm **Xem hành trình**, trang chi tiết tự chọn chuyến tương ứng theo ID, kể cả khi có nhiều chuyến cùng ngày. Nếu chuyến đã thay đổi, kiểm tra lại dữ liệu hiện thời trước khi cho khách đặt.
- Mặc định ưu tiên tour nổi bật còn chỗ, sau đó tour còn chỗ theo ngày khởi hành gần nhất, tour đã hết chỗ, cuối cùng tour chưa có lịch. Khách có thể sắp xếp theo giá, điểm đánh giá hoặc ngày khởi hành gần nhất.
- Tour chưa có lịch công khai hiển thị **Liên hệ tư vấn** và giữ luồng tư vấn hiện có. Loại tour đó khi khách lọc ngày, giá hoặc yêu cầu còn chỗ.

### 3. Hành trình nổi bật trên trang chủ

- Trong khối **Hành trình nổi bật** của trình biên tập trang chủ, nhân viên chọn tối đa sáu tour và kéo thả để sắp xếp. Tuân theo bản nháp, xem trước và đăng theo ngôn ngữ của trang chủ.
- Trang chủ giữ bố cục giới thiệu hiện có và thứ tự các tour được chọn còn công khai. Khi thiếu, tự bổ sung từ tour đã đăng cùng ngôn ngữ, ưu tiên còn chỗ và không lặp. Nếu chỉ có hai tour hợp lệ thì hiện hai.
- Nút **Xem tất cả hành trình** mở danh sách. Số lượng tour giới thiệu ở phần khác của trang chủ vẫn phản ánh tổng số tour đã đăng.

### 4. Đánh giá sau chuyến đi

#### Quyền gửi và lời mời

Tài khoản đăng nhập phải sở hữu ít nhất một **Đơn đặt tour** ở trạng thái **Đã xác nhận** của chuyến, có ít nhất một **Hành khách** được điểm danh **Có mặt** còn hiệu lực trên chính đơn đó. **Trạng thái điều hành** của chuyến phải là **Đã hoàn thành** do nhân viên xác nhận. Ngày về dự kiến hoặc tab Đã hoàn thành của tài khoản không đủ để mở quyền.

- Người đặt hộ được đại diện đoàn. Mỗi tài khoản có một đánh giá cho mỗi chuyến dù sở hữu nhiều đơn trên chuyến đó. Đi lại cùng tour ở chuyến khác được đánh giá riêng.
- Thêm nút **Đánh giá hành trình** trong email cảm ơn và **Tour đã đặt**. Gửi thông báo trên website cho chủ tài khoản đủ điều kiện. Email liên hệ có thể khác email tài khoản. Mở liên kết vẫn phải đăng nhập và được kiểm tra quyền theo đơn.
- Không giới hạn thời gian gửi. Đơn cũ có đủ dữ liệu được đánh giá từ **Tour đã đặt**. Không gửi email hay thông báo hồi tố. Mở rồi hoàn thành lại chuyến không tạo lời mời trùng.

#### Viết và đọc đánh giá

- Khách phải chọn từ 1 đến 5 sao, có thể viết tối đa 2.000 ký tự và đính kèm tối đa 5 ảnh thực tế. Báo lỗi khi vượt giới hạn và giữ nội dung để sửa. Khách được sửa, xóa bài của mình. Bài hợp lệ được đăng trực tiếp, trừ trường hợp kiểm duyệt ở mục 5.
- Bài công khai có ảnh đại diện, tên che một phần như **Nguyễn Văn H.**, nhãn **Đơn đặt tour đã xác minh**, thời gian, số sao, nhận xét, ảnh và phản hồi nếu có. Không trả email, số điện thoại hay mã đơn trong dữ liệu công khai.
- Đặt phần đánh giá trước **Hành trình liên quan**. Hiển thị điểm trung bình trên 5, tổng số bài, phân bố 1–5 sao, danh sách và nút **Xem thêm đánh giá**. Khách lọc theo số sao, bài có ảnh, xem ảnh lớn và sắp xếp theo mới nhất, điểm cao nhất hoặc thấp nhất.
- VI và EN dùng chung đánh giá theo hành trình, giữ nguyên ngôn ngữ khách viết. Chỉ bài công khai đóng góp vào số lượng, điểm trung bình, phân bố sao, lọc và sắp xếp tour. Khi không còn bài công khai, hiện **Chưa có đánh giá**.

### 5. Quản lý đánh giá trên Dashboard

- Menu **Đánh giá** có tổng số đánh giá, điểm trung bình, phân bố số sao và bảng gồm khách hàng, tour, số sao, nội dung, ngày gửi, trạng thái. Lọc theo tour, số sao, trạng thái và khoảng thời gian. Chi tiết có nội dung, ảnh và đơn liên quan.
- Nhân viên có quyền phản hồi được trả lời công khai dưới bài với danh nghĩa đơn vị tổ chức. Người kiểm duyệt được ẩn và hiện lại, ghi nhận lý do. Nhân viên không được sửa nội dung hoặc số sao của khách.
- Bài bị ẩn do kiểm duyệt vẫn hiển thị cho chủ bài trong tài khoản kèm lý do. Khi khách sửa, bài chuyển sang **Chờ duyệt lại** và chỉ công khai sau khi được duyệt và đủ điều kiện.
- Khi mở lại chuyến đã hoàn thành, tạm ẩn toàn bộ đánh giá của chuyến. Khi hoàn thành lại, kiểm tra lại đơn và điểm danh. Chỉ tự khôi phục bài trước đó công khai và vẫn đủ điều kiện. Bài bị kiểm duyệt, đang chờ duyệt lại hoặc đã xóa không được tự xuất hiện trở lại.

## Quyền và contract liên quan

### Quyết định về dữ liệu và tích hợp

- **Điểm đến và hành trình.** Một điểm đến dùng được cho nhiều hành trình và một hành trình có thể gắn nhiều điểm đến. Liên kết qua định danh điểm đến để tên VI và EN cùng trỏ về một địa điểm. Giữ nhãn văn bản của tour cũ trong quá trình chuẩn hóa.
- **Kết quả tìm kiếm.** Cùng điều kiện tìm kiếm phải cho cùng tập tour khi tính tổng, sắp xếp và lấy từng trang. Mỗi kết quả có thông tin thẻ, URL công khai, giá từ, chuyến khớp nếu có, số đánh giá công khai và điểm trung bình nếu có bài. Tổng số kết quả đếm theo hành trình.
- **Đánh giá.** Dùng tài khoản và chuyến để kiểm tra tính duy nhất, đơn và điểm danh để kiểm tra quyền, hành trình để tổng hợp số sao cho cả VI và EN. Khi hai yêu cầu hợp lệ gửi cùng lúc, chỉ một bài được ghi nhận.
- **Hiển thị và kiểm duyệt.** Xét riêng quyết định kiểm duyệt và điều kiện tham gia chuyến. Mở lại chuyến chỉ tạm dừng hiển thị, vẫn giữ lý do ẩn và trạng thái chờ duyệt. Khi bài thay đổi số sao hoặc khả năng hiển thị, danh sách và trang chi tiết cùng dùng kết quả đã cập nhật.

### Trách nhiệm và quyền truy cập

| Bên gọi                    | Phạm vi và trách nhiệm                                                                                                                                                                                                                             |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website công khai          | Qua BFF, mở rộng truy vấn danh sách `/public/tours` cho gợi ý, bộ lọc, sắp xếp, phân trang, tổng số tour và thông tin chuyến khớp. Chi tiết đọc theo ID công khai. Giữ tương thích cho các nơi đang tra cứu nhãn tour và hành trình liên quan.     |
| Biên tập viên              | Dùng quyền sửa và đăng nội dung trang chủ hiện có. Identity lưu lựa chọn và thứ tự tour trong khối nội dung. Booking cung cấp dữ liệu hành trình và chuyến theo [quyết định về chủ sở hữu dữ liệu](../adr/0002-website-content-data-ownership.md). |
| Nhân viên quản lý điểm đến | Kiểm tra quyền xem, tạo, sửa và xóa danh mục theo thao tác. Phần chọn điểm đến trong trình soạn hành trình tôn trọng quyền sửa và đăng tour hiện có.                                                                                               |
| Khách đăng nhập            | BFF xác thực tài khoản. Booking xác minh đơn, hành khách và [trạng thái điều hành](../adr/0012-departure-operation-status.md). Kiểm tra quyền sở hữu khi ghi, sửa, xóa và gắn ảnh từ Media.                                                        |
| Nhân viên quản lý đánh giá | Tách quyền xem, phản hồi và kiểm duyệt ở cả Dashboard và API. Giữ quyền truy cập đơn khi mở chi tiết đơn liên quan.                                                                                                                                |
| Gửi lời mời                | Dùng luồng hoàn thành chuyến, email cảm ơn và thông báo trong ứng dụng hiện có. Việc gửi lại sự kiện không tạo lời mời trùng.                                                                                                                      |

## Cách kiểm thử

Nghiệm thu qua thao tác trên website, Dashboard và phản hồi HTTP của BFF. Đối chiếu kết quả khách hoặc nhân viên quan sát được sau khi tải lại. Tránh ràng buộc bài kiểm thử với cấu trúc component, câu truy vấn hay số lần gọi hàm nội bộ.

| Phạm vi                    | Cách kiểm tra và mẫu hiện có                                                                                                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website và tài khoản khách | Theo luồng chọn chuyến và xem chi tiết đơn VI/EN hiện có. Bắt đầu ở trang chủ, lọc tour, mở chi tiết, quay lại danh sách. Từ đơn đủ điều kiện, gửi đánh giá và kiểm tra kết quả công khai.      |
| Dashboard                  | Dùng luồng xem trước và đăng nội dung trang chủ để kiểm tra tour nổi bật. Dùng các tài khoản khác quyền để đối chiếu việc sửa danh mục, phản hồi và kiểm duyệt với kết quả khách nhìn thấy.     |
| API qua BFF                | Theo cách kiểm tra HTTP của điều hành chuyến và thông báo. Gửi trực tiếp yêu cầu sai quyền, dữ liệu vượt giới hạn và yêu cầu trùng. Đọc lại kết quả để xác nhận không có thay đổi ngoài ý muốn. |

## Tiêu chí nghiệm thu

### Điểm đến và trang chủ

- [ ] Từ danh sách, mở **Chỉnh sửa thông tin**, sửa một bản ngôn ngữ rồi lưu. Danh sách cập nhật tại chỗ, trạng thái phản ánh bản nháp và trang công khai giữ nguyên. Hủy không ghi dữ liệu. Khi có xung đột phiên bản, giữ thông tin đã nhập và cho phép tải lại. Người chỉ xem không có hai thao tác sửa.

- [ ] Nhân viên có quyền thêm, tìm, sửa điểm đến VI/EN và thay đổi trạng thái. Xóa điểm đang dùng bị chặn cả trên Dashboard và API. Xóa điểm chưa dùng thành công.
- [ ] Tour qua ba điểm xuất hiện đúng một lần khi chọn một, hai hoặc cả ba điểm. Tour cũ khớp rõ ràng được liên kết. Tour chưa khớp giữ nguyên nội dung, URL, khả năng tìm kiếm và chỉnh sửa.
- [ ] Sắp lại sáu tour, xem trước và đăng cho VI. Trang VI hiển thị đúng thứ tự, EN giữ cấu hình của mình. Không lưu được lựa chọn thứ bảy. Gỡ một tour khỏi danh sách công khai thì trang chủ bù tour hợp lệ, không trùng.
- [ ] Khi có hơn sáu tour, trang chủ chỉ giới thiệu sáu, số tổng vẫn đúng. Menu, nút khám phá và nút xem tất cả mở đúng trang danh sách theo ngôn ngữ.

### Tìm kiếm và chọn chuyến

- [ ] Gõ `da lat` tìm và gợi ý được Đà Lạt. Không lộ tour đã xóa, bản nháp hoặc tour chưa đăng ở ngôn ngữ khách đang xem.
- [ ] Với 13 tour khớp, trang đầu có 12, trang sau có 1. Sắp xếp áp dụng trên cả 13 tour. Đổi bộ lọc, gỡ riêng từng điều kiện, xóa tất cả, sao chép URL và quay lại đều cho kết quả tương ứng.
- [ ] Xác minh lưới 3/2/1 cột, bộ lọc trên điện thoại, trạng thái tải, lỗi và không có kết quả. Mỗi thẻ có thông tin phù hợp với dữ liệu tour.
- [ ] Thử hai chuyến tháng 3 như ví dụ ở mục 2. Kiểm tra thêm lọc thời lượng, số sao và sắp xếp theo giá, đánh giá, ngày đi. Giá và chuyến chọn trên trang chi tiết phải khớp bộ lọc.
- [ ] Khi hai chuyến cùng ngày có giá khác nhau và chỉ một chuyến nằm trong ngân sách, thẻ dẫn đến đúng chuyến trong ngân sách. Một tour có nhiều chuyến khớp vẫn chỉ được tính một lần vào tổng số kết quả.
- [ ] Khi không lọc, bốn nhóm tour hiển thị đúng thứ tự mặc định. Tour chưa có lịch dẫn đến tư vấn và biến mất khi lọc theo ngày, giá hoặc còn chỗ.

### Đánh giá của khách

- [ ] Chủ đơn đặt hộ có hành khách Có mặt đánh giá được sau khi kết thúc chuyến. API từ chối khi chưa đăng nhập, sai chủ đơn, đơn chưa xác nhận, thiếu điểm danh hợp lệ hoặc chuyến chỉ mới qua ngày về.
- [ ] Hai chủ đơn cùng chuyến, chỉ đơn thứ nhất có người được điểm danh Có mặt. Chủ đơn thứ hai không được dùng kết quả điểm danh của đơn thứ nhất để đánh giá. Yêu cầu bị từ chối không làm thay đổi số lượt hoặc điểm trung bình.
- [ ] Một tài khoản có hai đơn hợp lệ cùng chuyến gửi đồng thời chỉ tạo một bài. Cùng khách đi chuyến khác của tour đó vẫn đánh giá được.
- [ ] Email cảm ơn có đường dẫn đánh giá, tài khoản đủ điều kiện có thông báo và nút trong đơn. Người nhận email khác chủ đơn không thể dùng liên kết để đánh giá thay. Chuyến cũ đủ điều kiện có nút nhưng không phát sinh lời mời hồi tố.
- [ ] Chấp nhận bài chỉ có sao và bài 2.000 ký tự kèm 5 ảnh. API từ chối thiếu sao, điểm ngoài 1–5, 2.001 ký tự, ảnh thứ sáu hoặc ảnh thuộc tài khoản khác. Người khác không thể sửa, xóa bài.
- [ ] Bài mới công khai ngay, che tên và không lộ thông tin liên hệ hay mã đơn. VI/EN hiển thị cùng điểm và nguyên văn. Thử lọc sao, bài có ảnh, xem ảnh lớn, sắp xếp và xem thêm.
- [ ] Hai bài 5 và 3 sao cho điểm 4/5. Khi bài 3 sao bị ẩn, điểm còn 5/5 với một bài. Xóa bài 5 sao thì hiện **Chưa có đánh giá**. Thẻ, bộ lọc, phân bố sao và chi tiết nhất quán.
- [ ] Chủ bài sửa đánh giá công khai duy nhất từ 3 lên 5 sao. Tổng số bài vẫn là một, phân bố sao và điểm trên cả VI/EN thay đổi. Tour xuất hiện khi lọc 5 sao.

### Phản hồi và kiểm duyệt

- [ ] Dashboard hiển thị thống kê, lọc theo cả bốn tiêu chí và mở đúng bài, ảnh, đơn. API từ chối phản hồi hoặc kiểm duyệt khi chỉ có quyền xem. Nhân viên không thay đổi được nội dung hoặc số sao của khách.
- [ ] Phản hồi xuất hiện dưới bài. Khi ẩn, chủ bài thấy lý do. Khách sửa bài đã ẩn thì phải chờ duyệt lại. Chỉ sau khi duyệt bài mới trở lại danh sách công khai nếu vẫn đủ điều kiện.
- [ ] Mở lại chuyến làm bài tạm biến mất khỏi danh sách và điểm trung bình. Khi hoàn thành lại, bài hợp lệ trở lại. Bài mất điều kiện điểm danh, đã ẩn, chờ duyệt lại hoặc đã xóa không được khôi phục. Không có lời mời trùng.

## Ngoài phạm vi

Các tab danh mục khác, dịch tự động nhận xét, gửi lời mời hàng loạt cho chuyến cũ và thay đổi quy trình đặt tour, thanh toán hoặc xác nhận hoàn thành chuyến.

## Ghi chú

Nhãn **Đơn đặt tour đã xác minh** xác nhận rằng có hành khách trong đơn đã tham gia. Người viết có thể là người đặt hộ. Điểm và số lượt trên thẻ tour lấy từ các bài công khai, độc lập với nội dung giới thiệu do nhân viên biên tập.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi cần chốt trong phạm vi 25 quyết định đã thống nhất.
