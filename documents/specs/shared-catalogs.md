# Quản lý danh mục dùng chung

Status: `resolved`

Type: `enhancement`

## Mục tiêu và phạm vi

### Vấn đề

Nhân viên đã có thể chọn điểm đến từ danh mục nhưng vẫn phải nhập lại địa điểm tập trung trên từng chuyến và mốc tuổi trên từng hành trình. Khi địa chỉ thay đổi, nhân viên khó biết chuyến nào cần cập nhật. Nếu sửa đồng loạt, khách có thể nhận điểm hẹn khác với thư đã gửi hoặc bị phân nhóm tuổi khác với lúc đặt tour.

Quyền vào trang danh mục hiện phụ thuộc vào quyền xem Điểm đến. Nhân viên chỉ phụ trách điểm tập trung cần vào được đúng phần việc của mình.

### Giải pháp

Mở rộng **Quản lý danh mục** thành nơi quản lý dữ liệu dùng chung cho toàn hệ thống, trước mắt gồm Điểm đến, Điểm tập trung và Chính sách độ tuổi. Nhân viên chọn dữ liệu ngay trong nghiệp vụ, tra cứu nơi sử dụng và chủ động áp dụng thay đổi cho từng chuyến hoặc hành trình. Liên kết điểm đến tiếp tục phục vụ tìm kiếm nhất quán trên website.

## Nhu cầu người dùng

1. Là nhân viên quản lý danh mục, tôi muốn truy cập các loại dữ liệu dùng chung từ một mục trên Dashboard để dễ tìm nơi cập nhật.
2. Là nhân viên quản lý danh mục, tôi muốn tìm theo tên và lọc theo trạng thái để phân biệt mục đang hoạt động với mục đã ngừng sử dụng.
3. Là nhân viên quản lý danh mục, tôi muốn xem, thêm và sửa thông tin tiếng Việt và tiếng Anh trong cùng biểu mẫu để đối chiếu hai bản.
4. Là nhân viên điều hành, tôi muốn dùng biểu mẫu toàn màn hình trên điện thoại để cập nhật địa điểm khi đang ở điểm hẹn.
5. Là nhân viên nhập liệu, tôi muốn đóng hoặc hủy chỉnh sửa biểu mẫu danh mục ngay khi không cần lưu.
6. Là nhân viên quản lý danh mục, tôi muốn ngừng sử dụng rồi kích hoạt lại một mục để kiểm soát lựa chọn mới mà vẫn giữ dữ liệu cũ.
7. Là nhân viên quản lý danh mục, tôi muốn xem tổng số nơi sử dụng và mở các liên kết được phép xem để đánh giá tác động trước khi sửa.
8. Là nhân viên điều hành, tôi muốn thấy các chuyến sắp đi trước khi tra cứu nơi dùng một điểm tập trung để ưu tiên kiểm tra thông tin sắp gửi khách.
9. Là nhân viên quản lý danh mục, tôi muốn xóa mục không còn tham chiếu và biết lý do khi bị chặn để tránh làm mất liên kết đang dùng.
10. Là nhân viên lập hành trình, tôi muốn tạo nhanh mục còn thiếu ngay khi đang chọn để tiếp tục làm việc mà không phải nhập lại biểu mẫu chính.
11. Là nhân viên lập hành trình, tôi muốn chọn nhiều điểm đến và giữ nhãn hiển thị riêng để mô tả đúng tuyến đi.
12. Là khách tìm tour, tôi muốn tìm thấy mọi hành trình liên quan sau khi đổi tên điểm đến để không bỏ sót lựa chọn.
13. Là nhân viên điều hành, tôi muốn tìm điểm tập trung theo tên hoặc địa chỉ ngoài vùng điểm đến để đón khách tại nơi xuất phát.
14. Là nhân viên điều hành, tôi muốn lưu tên, địa chỉ, bản đồ và hướng dẫn tìm địa điểm dùng chung để tránh nhập lại cho từng chuyến.
15. Là nhân viên quản lý điểm tập trung, tôi muốn được báo khi tên và địa chỉ trùng nhau để tránh tạo hai mục cho cùng một điểm hẹn.
16. Là nhân viên điều hành, tôi muốn đặt ngày giờ, số liên hệ và lưu ý riêng cho từng chuyến để hai đoàn hẹn cùng nơi có thể nhận hướng dẫn khác nhau.
17. Là nhân viên điều hành, tôi muốn nhập riêng điểm tập trung cho một đoàn để không phải thêm địa điểm chỉ dùng một lần vào danh mục.
18. Là nhân viên điều hành, tôi muốn chỉnh riêng thông tin đã chọn mà vẫn biết mục gốc để có thể đối chiếu lại khi cần.
19. Là nhân viên phụ trách hành trình, tôi muốn phân biệt dữ liệu đã tùy chỉnh với dữ liệu gốc vừa thay đổi để biết tại sao hai bộ mốc tuổi khác nhau.
20. Là nhân viên điều hành, tôi muốn xem khác biệt trước khi áp dụng lại điểm tập trung cho một chuyến để biết thông tin nào của đoàn sẽ thay đổi.
21. Là nhân viên sử dụng danh mục, tôi muốn nhận biết mục đã ngừng sử dụng để giữ thông tin đã áp dụng hoặc chọn mục thay thế.
22. Là nhân viên điều hành, tôi muốn quyết định gửi email khi lưu thay đổi điểm hẹn trên chuyến để tránh báo khách lúc mới sửa danh mục.
23. Là người đặt tour, tôi muốn xem cùng một điểm hẹn trong chi tiết đơn và email, kể cả khi thiếu bản dịch, để đến đúng nơi.
24. Là nhân viên quản lý chính sách độ tuổi, tôi muốn đặt tên và hai mốc tuổi cho từng chính sách để nhiều hành trình có thể dùng chung quy tắc phân nhóm.
25. Là nhân viên quản lý chính sách độ tuổi, tôi muốn được phân biệt lỗi trùng tên với cảnh báo trùng mốc để biết khi nào có thể tiếp tục lưu.
26. Là nhân viên quản lý chính sách độ tuổi, tôi muốn xem ảnh hưởng và xác nhận trước khi đổi mặc định để tránh thay đổi ngoài ý muốn cho hành trình mới.
27. Là nhân viên quản lý chính sách độ tuổi, tôi muốn được nhắc chọn chính sách thay thế trước khi ngừng chính sách mặc định để hành trình mới luôn có đủ mốc tuổi.
28. Là nhân viên lập hành trình, tôi muốn có sẵn chính sách mặc định và có thể chọn chính sách khác hoặc nhập mốc riêng để phù hợp với từng hành trình.
29. Là nhân viên lập hành trình, tôi muốn quay về chính sách mặc định hiện hành để thay thế cấu hình riêng mà không để trống mốc tuổi.
30. Là người đặt tour, tôi muốn biết nhóm tuổi theo ngày khởi hành bằng ngôn ngữ mình đang xem để chọn đúng nhóm cho từng hành khách.
31. Là nhân viên đặt tour, tôi muốn đơn mới dùng chính sách đã áp dụng trên hành trình và đơn cũ giữ mốc đã lưu để bảo toàn thông tin đã tư vấn.
32. Là nhân viên xử lý đổi chuyến, tôi muốn kiểm tra lại tuổi theo ngày đi mới và đúng chính sách của đơn hoặc hành trình đích để phát hiện trường hợp không phù hợp trước khi đổi.
33. Là người đặt tour, tôi muốn giữ chỗ cũ nếu không đổi được chuyến vì nhóm tuổi để đơn vẫn có hiệu lực như trước.
34. Là quản trị viên, tôi muốn cấp từng quyền Xem, Tạo, Sửa và Xóa theo loại danh mục để phân công đúng trách nhiệm.
35. Là nhân viên chỉ quản lý một loại danh mục, tôi muốn vào thẳng trang được cấp quyền để làm việc mà không cần quyền xem Điểm đến.
36. Là nhân viên có quyền thiết lập chuyến, tôi muốn chọn địa điểm có sẵn mà không cần quyền quản trị danh mục để hoàn thành công việc được giao.
37. Là quản trị viên, tôi muốn giữ quyền của các vai trò hiện có để việc bổ sung danh mục không tự mở rộng quyền truy cập.
38. Là người kiểm tra nhật ký, tôi muốn đối chiếu người thao tác, thời gian và giá trị trước, sau của từng thay đổi để truy nguyên một lần sửa hoặc đổi mặc định.
39. Là nhân viên vận hành, tôi muốn giữ nhãn điểm đến, điểm hẹn, mốc tuổi và dữ liệu đơn cũ khi chuyển đổi để tiếp tục phục vụ các đoàn đã đặt.

## Hành vi mong muốn

### Quản lý và tra cứu

- Trong nhóm **Quản trị**, đặt **Quản lý danh mục** giữa **Nội dung website** và **Tài khoản**. Menu mở rộng và thu gọn như **Tài khoản**, chỉ hiện các trang con được phép xem theo thứ tự **Điểm đến**, **Điểm tập trung**, **Chính sách độ tuổi**. Mỗi trang có đường dẫn, bảng và biểu mẫu riêng. Tìm kiếm trên Dashboard mở thẳng từng trang được cấp quyền.
- Chỉ cho chọn mới các mục đang hoạt động. Ngừng sử dụng giữ nguyên dữ liệu đã áp dụng. Kích hoạt lại cho phép chọn trở lại. Cho phép xóa khi không còn tham chiếu và mục không phải chính sách mặc định. Nếu bị chặn, báo lý do và giữ nguyên dữ liệu.
- Dùng chung bố cục xem, thêm và sửa trong khung bên phải trên máy tính, toàn màn hình trên điện thoại. Hiển thị các trường VI và EN trong cùng biểu mẫu. Khi đóng hoặc hủy một biểu mẫu có thay đổi chưa lưu, người dùng chọn tiếp tục chỉnh sửa hoặc bỏ thay đổi, kể cả khi tạo nhanh. Các ô trong bảng không có dữ liệu để trống.
- Ba bảng bắt đầu bằng ô chọn từng dòng hoặc chọn cả trang, tiếp theo là tên, thông tin riêng của từng danh mục, **Đang sử dụng**, **Trạng thái** và menu thao tác. Cột **Đang sử dụng** hiển thị tổng số tham chiếu, kể cả nơi nhân viên không có quyền xem chi tiết. Nhấn vào số lượng để mở khung liệt kê các hành trình liên kết với điểm đến hoặc chính sách độ tuổi, hoặc các chuyến liên kết với điểm tập trung, ưu tiên chuyến sắp đi. Chỉ hiển thị chi tiết và liên kết điều hướng trong phạm vi quyền xem nghiệp vụ tương ứng.
- Thanh thao tác hàng loạt chỉ tính các dòng đã chọn còn khớp bộ lọc. Cho phép xuất CSV theo các cột đang hiện, kích hoạt hoặc ngừng sử dụng với quyền sửa và xóa với quyền xóa. Trước khi ghi, hiển thị số mục đủ điều kiện để xác nhận. Bỏ qua chính sách mặc định khi thay đổi dữ liệu và bỏ qua mục đang được sử dụng khi xóa. Ô chọn dòng độc lập với ô **Mặc định**.
- Trong bộ chọn của cả ba loại, nhân viên có quyền tạo tương ứng có thể thêm nhanh một mục. Khi tạo thành công, tự chọn mục mới và giữ các dữ liệu khác đang nhập trên biểu mẫu chính.
- Khi kiểm tra trùng, bỏ qua khác biệt chữ hoa, chữ thường và khoảng trắng thừa. Giữ quy tắc hiện có của điểm đến. Với điểm tập trung, chặn lưu nếu cả tên và địa chỉ đều trùng. Với chính sách độ tuổi, chặn tên trùng và chỉ cảnh báo khi tên khác nhưng hai mốc tuổi trùng nhau.
- [Nhật ký hệ thống](system-audit-logs.md) ghi người thao tác, thời gian và giá trị trước, sau tương ứng khi thêm, sửa, xóa, đổi trạng thái hoặc đặt mặc định.

### Tùy chỉnh và cập nhật từ danh mục

- Sau khi chọn điểm tập trung cho chuyến, nhân viên có thể chỉnh riêng dữ liệu đã chọn và giữ liên kết với mục gốc. Hành trình cũ từng chỉnh mốc tuổi khi còn liên kết vẫn giữ dữ liệu và nhãn **Đã tùy chỉnh**. Khi chọn chính sách có sẵn, hai mốc tuổi chỉ được xem. Chọn **Thiết lập riêng** để sửa và lưu mốc tuổi độc lập.
- Khi dữ liệu gốc thay đổi, hiển thị **Danh mục đã cập nhật** tại nơi sử dụng. Nhân viên có thể so sánh các giá trị trước khi chọn **Áp dụng lại từ danh mục**. Chỉ thay thế phần dữ liệu lấy từ danh mục tại chuyến hoặc hành trình đang sửa. Không áp dụng lại dữ liệu danh mục hàng loạt cho các chuyến hoặc hành trình.
- Khi mục gốc ngừng hoạt động, hiển thị **Đã ngừng sử dụng** tại nơi liên kết và giữ nguyên dữ liệu hiện tại. Cho phép chọn mục khác đang hoạt động. Với điểm tập trung và chính sách độ tuổi, vẫn cho chỉnh riêng nhưng chặn áp dụng lại từ mục đã ngừng sử dụng.

Xem [quyết định về cách áp dụng thay đổi](../adr/0014-shared-catalog-updates.md).

### Điểm đến

Hành trình chọn một hoặc nhiều điểm đến từ danh mục. Ô chọn có cùng chiều cao ban đầu với các ô nhập khác, cho tìm tên VI/EN trong danh sách xổ xuống. Khi nhập tên mà không có kết quả, người có quyền tạo được đề nghị thêm điểm đến với tên đã điền sẵn theo ngôn ngữ giao diện. Trang danh mục và biểu mẫu điểm đến không hiển thị ảnh. Giữ dữ liệu ảnh đã lưu. Xem [quy tắc về nhãn hiển thị và hành trình cũ](tour-search-and-reviews.md#1-quản-lý-danh-mục-điểm-đến).

### Điểm tập trung

- Điểm tập trung độc lập với điểm đến. Tìm theo tên hoặc địa chỉ trong toàn bộ điểm tập trung đang hoạt động, kể cả khi địa điểm nằm ngoài các điểm đến của hành trình.
- Danh mục lưu tên địa điểm và hướng dẫn tìm địa điểm bằng tiếng Việt, có thể bổ sung tiếng Anh. Hai ngôn ngữ dùng chung địa chỉ và liên kết Google Maps. Trên giao diện khách, chi tiết đơn và email tiếng Anh, dùng tiếng Việt thay cho từng trường thiếu bản dịch.
- Mỗi chuyến có một điểm tập trung chung khi thiết lập thông tin tập trung. Nhân viên chọn từ danh mục hoặc nhập riêng cho chuyến. Ngày giờ hẹn, số điện thoại người phụ trách và lưu ý riêng thuộc từng chuyến.
- Chuyến giữ thông tin đã thiết lập khi danh mục thay đổi. Nhân viên có thể chủ động cập nhật từ danh mục.
- Sửa danh mục không gửi thông báo cho khách. Khi lưu thay đổi ngày giờ, tên hoặc địa chỉ điểm hẹn trên chuyến, hỏi nhân viên có gửi email cho khách không. Giữ thông báo trong ứng dụng, lịch sử và giới hạn chỉnh sửa của [Điều hành chuyến](departure-operations.md). Chặn cập nhật khi chuyến đã khởi hành.

### Chính sách độ tuổi

- Mỗi chính sách có tên và hai mốc tuổi tăng dần. Tuổi vào ngày khởi hành dưới mốc thứ nhất thuộc nhóm em bé, từ mốc thứ nhất đến dưới mốc thứ hai thuộc nhóm trẻ em, từ mốc thứ hai thuộc nhóm người lớn. Giá từng nhóm do lịch khởi hành quy định.
- Tên chính sách chỉ dùng nội bộ, không cần nhập song ngữ. Khách xem nhóm và mốc tuổi theo ngôn ngữ đang sử dụng.
- Toàn hệ thống có một chính sách mặc định. Ban đầu là **Tiêu chuẩn** với mốc 2 và 12 tuổi. Người có quyền Sửa chọn ô trong cột **Mặc định** sau hai cột tuổi và xác nhận thay đổi. Không thể bỏ chọn mặc định hiện tại hoặc chọn chính sách đã ngừng. Hành trình mới được chọn sẵn chính sách mặc định.
- Trên biểu mẫu hành trình, ô **Chính sách độ tuổi** nằm trên hai ô tuổi tối thiểu đặt cạnh nhau, trẻ em bên trái và người lớn bên phải. Không dùng khung hoặc tiêu đề riêng cho nhóm này.
- Chỉ chính sách đang hoạt động mới được làm mặc định. Phải chọn chính sách thay thế trước khi ngừng sử dụng hoặc xóa chính sách mặc định. Sau khi thay thế, vẫn kiểm tra tham chiếu khi xóa.
- Nhân viên chọn chính sách có sẵn hoặc **Thiết lập riêng** trong bộ chọn. Khi tìm tên không có kết quả, người có quyền tạo được đề nghị thêm chính sách với tên đã nhập. Nếu hủy, giữ nguyên lựa chọn và hai mốc tuổi. Nếu lưu thành công, tự chọn chính sách mới. Không đặt nút thêm hoặc dùng mặc định bên dưới bộ chọn. Các mốc đã lưu trên hành trình không tự đổi theo danh mục.
- Đơn mới dùng mốc tuổi của hành trình tại thời điểm tạo đơn. Đổi chính sách của hành trình giữ nguyên mốc tuổi của mọi đơn đã tạo, kể cả đơn chờ thanh toán.

### Đổi chuyến

Giữ [quy tắc đổi chuyến trên đơn](dashboard-bookings.md). Đổi lịch trong cùng hành trình giữ mốc tuổi của đơn. Đổi sang hành trình khác dùng mốc tuổi của hành trình mới. Kiểm tra lại tuổi theo ngày khởi hành mới, chặn lưu nếu hành khách không còn phù hợp với nhóm tuổi.

### Dữ liệu hiện có

- Giữ điểm đến, liên kết với hành trình và nhãn hiển thị tùy chỉnh.
- Giữ thông tin tập trung đã nhập riêng trên từng chuyến. Không tự tạo điểm tập trung dùng chung từ các thông tin này.
- Liên kết hành trình chưa cấu hình tuổi hoặc có mốc 2 và 12 với chính sách **Tiêu chuẩn**. Giữ các cặp mốc khác dưới dạng cấu hình riêng của hành trình.
- Giữ nguyên mốc tuổi đã lưu trên tất cả đơn đặt tour.

## Quyền và contract liên quan

### Quyết định triển khai

- **Dashboard và Identity.** Trong nhóm **Quản trị** của bảng Phân quyền, mỗi loại danh mục có một dòng ngang hàng với các trang tài khoản và bốn quyền Xem, Tạo, Sửa và Xóa. Đường dẫn cũ `/dashboard/catalogs` mở trang danh mục đầu tiên được phép xem. Giữ nguyên quyền Điểm đến của vai trò hiện có, không tự cấp quyền cho hai loại mới.
- **BFF và Booking.** Dùng luồng HTTP qua BFF và gRPC đến Booking hiện có. BFF kiểm tra quyền trên từng thao tác. Booking quản lý danh mục, kiểm tra trùng, tham chiếu, trạng thái và chính sách mặc định trước khi ghi. Tách dữ liệu cần cho bộ chọn nghiệp vụ khỏi thông tin quản trị và chi tiết nơi sử dụng.
- **Hành trình và Điều hành chuyến.** Hành trình giữ liên kết điểm đến. Với điểm tập trung và chính sách độ tuổi, lưu giá trị đã áp dụng cùng thông tin nguồn nếu có. Phải phân biệt được thay đổi riêng với thay đổi ở nguồn ngay cả khi cả hai cùng xảy ra. Khi đọc lại, trả đủ dữ liệu để so sánh và xác định có được áp dụng lại hay không.
- **Đơn đặt tour và thông báo.** Khi tạo đơn, lấy mốc tuổi đã áp dụng trên hành trình. Khi hiển thị điểm hẹn hoặc gửi thư, lấy thông tin tập trung đã lưu cho chuyến. Việc sửa mục gốc không thay đổi các giá trị này và không phát thông báo thay đổi điểm hẹn.
- **Nhật ký hệ thống.** Dùng luồng ghi nhật ký quản trị của Booking cho thay đổi danh mục. Khi nhân viên áp dụng vào chuyến hoặc hành trình, giữ lịch sử của nghiệp vụ tương ứng để phân biệt lần sửa mục gốc với lần áp dụng.

### Quyền sử dụng và quyền quản trị

- Nhân viên có quyền thực hiện nghiệp vụ được chọn dữ liệu trong phạm vi nghiệp vụ đó mà không cần quyền quản trị danh mục. Tạo nhanh yêu cầu cùng quyền Tạo như trong trang tương ứng. Kiểm tra quyền cả trên giao diện và API.
- Đặt mặc định dùng quyền Sửa chính sách độ tuổi. Trước khi đổi, yêu cầu xác nhận và giải thích chính sách mới sẽ được chọn sẵn cho hành trình tạo sau đó.
- Giữ quyền sửa nghiệp vụ hiện có. Thay đổi mốc tuổi trên hành trình vẫn cần quyền sửa và đăng hành trình. Cập nhật điểm hẹn vẫn cần quyền sửa điều hành chuyến. Việc chọn mặc định cho một hành trình khác với việc đổi chính sách mặc định toàn hệ thống.

## Cách kiểm thử

Kiểm tra kết quả người dùng hoặc bên gọi quan sát được sau khi thao tác và đọc lại. Với thao tác bị từ chối, kiểm tra cả lý do và dữ liệu được giữ nguyên. Không ràng buộc kiểm thử vào tên hàm nội bộ, cấu trúc bảng hay thứ tự gọi giữa các lớp.

### Nghiệp vụ qua HTTP

Dùng các bài kiểm thử tích hợp hiện có đi từ HTTP của BFF qua Booking đến PostgreSQL làm điểm kiểm thử chính. Dùng lại tình huống tạo hành trình song ngữ, sửa điểm hẹn theo chuyến, đổi chuyến và tra nhật ký. Đối chiếu kết quả giữa các vai trò, chi tiết đơn của khách và thông báo tương ứng.

- **Danh mục và quyền.** Thử người chỉ được chọn trong nghiệp vụ, người chỉ xem một trang và người có từng quyền ghi. Gọi trực tiếp thao tác không được cấp, kiểm tra giới hạn dữ liệu trả về, tạo nhanh, trùng dữ liệu, đặt mặc định, ngừng sử dụng, kích hoạt lại và xóa trước, sau khi gỡ tham chiếu.
- **Hành trình và chuyến.** Cho hai nơi dùng chung một mục, chỉnh riêng một nơi rồi sửa mục gốc. Đọc lại cả hai trước và sau khi áp dụng lại cho một nơi. Kiểm tra nhãn điểm đến tùy chỉnh, cả hai ngôn ngữ, lịch sử chuyến, nhật ký và email khi có hoặc không có thay đổi thực tế trên chuyến.
- **Đặt tour.** Tạo đơn trước và sau khi đổi chính sách, gồm cả đơn chờ thanh toán. Thử ngày sinh đúng hai mốc tuổi, đổi lịch cùng hành trình và đổi sang hành trình khác. Khi bị từ chối, đọc lại đơn và số chỗ để xác nhận không bị thay đổi.
- **Chuyển đổi dữ liệu.** Chuẩn bị hành trình chưa cấu hình, hành trình có mốc 2 và 12, hành trình có mốc khác, chuyến đã có điểm hẹn và đơn cũ. Chạy chuyển đổi theo cách bộ kiểm thử Booking chuẩn bị cơ sở dữ liệu. Đọc lại qua API để đối chiếu liên kết, giá trị riêng, quyền cũ và chính sách mặc định.

### Tương tác trên trình duyệt

Dùng lại cách kiểm thử chỉnh sửa thông tin hành trình song ngữ từ danh sách trên Dashboard. Kiểm tra trang đầu tiên theo quyền, biểu mẫu trên máy tính và điện thoại, giữ nội dung khi tạo nhanh, đóng ngay biểu mẫu chưa thay đổi, xác nhận khi bỏ thay đổi chưa lưu, so sánh thay đổi, xác nhận đổi mặc định và hiển thị từng trường khi thiếu bản dịch.

## Tiêu chí nghiệm thu

- [x] Khi sửa điểm đến dùng chung cho hai hành trình, cả hai vẫn được tìm thấy theo điểm đến đã cập nhật.
- [x] Nhân viên có thể nhập điểm tập trung riêng cho một chuyến mà không cần tạo mục trong danh sách dùng chung.
- [x] Khi hai chuyến dùng chung một điểm tập trung, sửa địa chỉ trong danh mục rồi chủ động cập nhật một chuyến chỉ làm đổi địa chỉ của chuyến đó.
- [x] Nhân viên có thể đặt mốc tuổi riêng cho một hành trình. Sửa chính sách trong danh mục không tự đổi mốc tuổi trên hành trình đã áp dụng chính sách đó.
- [x] Nhân viên chỉ được quản lý điểm tập trung thì chỉ thấy trang tương ứng và không thể sửa chính sách độ tuổi.
- [x] Nhân viên được thiết lập thông tin tập trung của chuyến vẫn chọn được điểm tập trung khi không có quyền quản trị danh mục.
- [x] Mỗi trang cho phép tìm và lọc theo trạng thái. Mục đã ngừng sử dụng không xuất hiện trong bộ chọn mới nhưng vẫn tra được nơi sử dụng theo quyền. Kích hoạt lại cho phép chọn mới. Xóa mục còn tham chiếu bị chặn kèm lý do. Xóa mục không còn tham chiếu và không phải mặc định thành công.
- [x] Hai chuyến chọn cùng địa điểm có thể hẹn giờ khác nhau, có số liên hệ và lưu ý riêng. Tên và hướng dẫn hỗ trợ VI/EN, dùng cùng địa chỉ và bản đồ.
- [x] Với chính sách Tiêu chuẩn, khách vừa đủ 2 tuổi vào ngày khởi hành thuộc nhóm trẻ em, vừa đủ 12 tuổi thuộc nhóm người lớn.
- [x] Sau khi đổi mặc định, hành trình mới được chọn sẵn chính sách mới. Hành trình đã lưu giữ nguyên mốc tuổi.
- [x] Khi đổi mốc người lớn từ 12 xuống 10 trên hành trình, khách 11 tuổi trong đơn chờ thanh toán đã tạo vẫn thuộc nhóm trẻ em. Đơn tạo sau thay đổi xếp khách 11 tuổi vào nhóm người lớn.
- [x] Khi sửa riêng địa chỉ trên chuyến rồi sửa điểm gốc, nhân viên thấy cả trạng thái tùy chỉnh và cảnh báo cập nhật. Xem khác biệt không làm đổi dữ liệu. Áp dụng lại giữ nguyên ngày giờ, số liên hệ và lưu ý riêng.
- [x] Sửa tên điểm tập trung trong danh mục không báo khách. Lưu tên mới vào chuyến chưa khởi hành cho phép chọn gửi hoặc không gửi email. Không thể áp dụng cho chuyến đã khởi hành.
- [x] Khi đổi chuyến, hệ thống kiểm tra đúng mốc tuổi theo hành trình và ngày đi mới. Nếu nhóm tuổi không phù hợp, đơn và chỗ trên chuyến cũ được giữ nguyên.
- [x] Sau khi chuyển dữ liệu cũ, chỉ hành trình chưa có mốc hoặc dùng mốc 2 và 12 được liên kết với **Tiêu chuẩn**. Nhãn điểm đến, thông tin tập trung và mốc tuổi trên đơn cũ được giữ nguyên.
- [x] Chỉ được đặt một chính sách đang hoạt động làm mặc định. Chặn ngừng sử dụng hoặc xóa chính sách mặc định khi chưa chọn chính sách thay thế.
- [x] Chặn trường hợp trùng cả tên và địa chỉ điểm tập trung hoặc trùng tên chính sách sau khi chuẩn hóa. Hai chính sách khác tên có thể lưu cùng cặp mốc sau khi hiện cảnh báo.
- [x] Tra được người thao tác, thời gian và thay đổi tương ứng trong nhật ký cho từng thao tác quản lý danh mục, kể cả đổi chính sách mặc định.
- [x] Vai trò cũ giữ quyền Điểm đến và không tự nhận quyền mới. Nhân viên chỉ có quyền xem Chính sách độ tuổi vào thẳng trang đó và không thể đổi mặc định qua giao diện hoặc API.
- [x] Nhân viên có quyền Sửa chính sách độ tuổi thấy ảnh hưởng trước khi xác nhận đổi mặc định. Hủy xác nhận giữ nguyên mặc định cũ.
- [x] Trong cả ba bộ chọn, người có quyền Tạo thêm nhanh được mục mới mà không mất dữ liệu đang nhập. Người thiếu quyền Tạo không thấy thao tác và bị từ chối nếu gọi API tạo.
- [x] Biểu mẫu danh mục mở bên phải trên máy tính, toàn màn hình trên điện thoại và cho nhập các bản dịch cùng lúc. Cả ba trang và các biểu mẫu tạo nhanh yêu cầu xác nhận trước khi bỏ thay đổi chưa lưu.
- [x] Nhân viên xem được tổng số nơi sử dụng nhưng chỉ mở được chi tiết trong phạm vi quyền. Chuyến sắp đi được ưu tiên trong danh sách của điểm tập trung.
- [x] Khi chỉ thiếu hướng dẫn tiếng Anh, chi tiết đơn và email tiếng Anh dùng tên tiếng Anh kèm hướng dẫn tiếng Việt. Khách không thấy tên chính sách nội bộ.
- [x] Mục đã ngừng sử dụng vẫn có nhãn tại nơi liên kết. Có thể chỉnh thông tin riêng và đổi sang mục đang hoạt động nhưng không thể áp dụng lại từ mục đã ngừng.
- [x] Từ **Thiết lập riêng**, chọn một chính sách trong danh sách sẽ áp dụng đủ hai mốc tuổi và khóa hai ô nhập. Hành trình mới vẫn chọn sẵn chính sách mặc định.
- [x] Chuyến đi Đà Lạt có thể tìm và chọn điểm tập trung tại TP.HCM theo tên hoặc địa chỉ.

## Ngoài phạm vi

- Nhiều điểm tập trung trên một chuyến, phân bổ hành khách theo điểm đón và giới hạn điểm tập trung theo điểm đến.
- Tự động ghi đè dữ liệu đã áp dụng, áp dụng hàng loạt hoặc tự tạo danh mục từ điểm hẹn nhập tay trước đây.
- Chuyển giá theo nhóm khách vào chính sách độ tuổi hoặc tính lại đơn cũ khi sửa danh mục.
- Danh mục phương tiện, dịch vụ, chính sách hủy, loại hình tour và các loại khác ngoài ba loại đã chốt.
- Chuyển cài đặt hệ thống, nội dung website hoặc quản lý vai trò vào trang danh mục.

## Ghi chú

Phạm vi này mở rộng trang danh mục trước đây chỉ có Điểm đến. Các quy tắc còn lại của quản lý hành trình, điều hành chuyến và đổi chuyến tiếp tục áp dụng.

## Câu hỏi nghiệp vụ còn mở

Phạm vi đợt đầu đã được xác nhận. Không còn câu hỏi nghiệp vụ cần chốt.
