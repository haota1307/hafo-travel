# Quản lý đơn đặt tour

Status: ready-for-agent

## Mục tiêu và phạm vi

### Vấn đề

Nhân viên đã có thể tiếp nhận yêu cầu tư vấn và quản lý lịch khởi hành, nhưng trang Đơn đặt tour chỉ hiển thị dữ liệu mẫu. Khi khách đồng ý đi tour qua điện thoại hoặc tin nhắn, nhân viên chưa thể ghi nhận đơn, giữ chỗ cho đoàn hay kiểm tra số chỗ thực sự còn bán được.

### Giải pháp

Tại `/dashboard/bookings`, nhân viên tạo đơn trực tiếp hoặc từ yêu cầu tư vấn, theo dõi hạn giữ chỗ và xác nhận thủ công. Mỗi thay đổi được phản ánh trên đơn, lịch khởi hành và các chỉ số liên quan của Tổng quan. Giao diện giữ bố cục bảng mẫu, dùng chung thanh công cụ, bộ lọc, phân trang và biểu mẫu với Lịch khởi hành.

### Nhu cầu của nhân viên

1. Là nhân viên tư vấn, tôi muốn chuyển yêu cầu thành đơn để tránh nhập lại thông tin.
2. Là nhân viên bán tour, tôi muốn tạo đơn cho người chưa có tài khoản để nhận đặt chỗ qua điện thoại.
3. Là nhân viên bán tour, tôi muốn kiểm tra đơn có cùng liên hệ và chuyến trước khi đặt thêm để tránh trùng đơn.
4. Là nhân viên điều hành, tôi muốn giữ chỗ theo số khách để nhận đoàn chưa có đủ danh sách.
5. Là nhân viên điều hành, tôi muốn thấy các đơn sắp hết hạn để kịp liên hệ với khách.
6. Là nhân viên được quyền xác nhận, tôi muốn chốt chỗ thủ công khi khách đã thỏa thuận với công ty.
7. Là nhân viên bán tour, tôi muốn giải thích giá từng nhóm khách, phụ thu và giảm giá cho người đặt.
8. Là nhân viên điều hành, tôi muốn xem chênh lệch giá và số chỗ trước khi đổi chuyến để khách quyết định.
9. Là nhân viên điều hành, tôi muốn hủy đơn kèm lý do để trả chỗ và giữ lại căn cứ xử lý.
10. Là quản lý, tôi muốn biết ai đã thay đổi đơn và thay đổi gì để giải quyết thắc mắc.
11. Là quản lý, tôi muốn theo dõi số đơn, lượt khách và mức lấp đầy thực tế để điều phối chuyến.
12. Là nhân viên bán tour, tôi muốn tìm khách có tài khoản để điền nhanh thông tin và dùng liên hệ riêng cho từng đơn.
13. Là nhân viên tư vấn, tôi muốn xem mọi đơn từ cùng yêu cầu để theo dõi khách đặt nhiều chuyến.
14. Là nhân viên bán tour, tôi muốn tìm theo mã đơn hoặc liên hệ và lọc theo ngày đặt, ngày đi để trả lời khách nhanh.
15. Là nhân viên điều hành, tôi muốn phân biệt người đặt với người đi để quản lý đoàn do người khác đặt hộ.
16. Là nhân viên điều hành, tôi muốn biết còn thiếu thông tin của bao nhiêu hành khách để chủ động bổ sung.
17. Là nhân viên điều hành, tôi muốn kiểm tra tuổi vào ngày đi để áp dụng đúng mức giá của hành trình.
18. Là nhân viên bán tour, tôi muốn gia hạn giữ chỗ trước khi hết hạn để khách có thêm thời gian quyết định.
19. Là nhân viên bán tour, tôi muốn tạo đơn mới từ đơn đã hủy để phục vụ khách đặt lại mà vẫn tra được đơn cũ.
20. Là nhân viên điều hành, tôi muốn đóng chuyến khi ngừng bán mà vẫn xử lý được các đơn hiện có.
21. Là nhân viên điều hành, tôi muốn hệ thống ngăn giảm sức chứa xuống dưới số chỗ đã nhận để giữ cam kết với khách.
22. Là quản trị viên, tôi muốn cấp hoặc thu hồi quyền cập nhật, xác nhận, hủy, đổi chuyến và điều chỉnh giá bằng một ô Sửa trên hàng Đơn đặt tour.
23. Là quản lý, tôi muốn phân biệt số liệu đặt tour thật với thực thu mẫu để tránh hiểu nhầm giá trị đơn là tiền đã nhận.

## Hành vi mong muốn

- Nhân viên tìm kiếm, lọc, xem chi tiết, tạo, chỉnh sửa, xác nhận, hủy đơn và xem lịch sử thay đổi. Đơn đã hủy vẫn được lưu để tra cứu và thống kê. Không có thao tác xóa đơn hay thùng rác.
- Người đặt cần có họ tên và ít nhất một trong hai thông tin liên hệ là số điện thoại hoặc email. Có thể nhập trực tiếp hoặc tìm tài khoản khách hàng để điền sẵn. Sửa thông tin trên đơn không thay đổi hồ sơ tài khoản.
- Mỗi đơn thuộc một lịch khởi hành. Nhân viên nhập số lượng người lớn, trẻ em và em bé, có thể bổ sung danh sách hành khách sau. Người đặt có thể không tham gia chuyến đi.
- Thao tác **Tạo đơn đặt tour** từ yêu cầu tư vấn điền sẵn thông tin liên hệ, hành trình và lịch khởi hành nếu có. Tạo thành công chuyển yêu cầu sang **Đã tư vấn**. Một yêu cầu có thể dẫn đến nhiều đơn. Chi tiết yêu cầu liệt kê các đơn liên quan, từng đơn liên kết về yêu cầu gốc. Hủy đơn không đổi trạng thái tư vấn.
- Tự cấp mã duy nhất tăng dần từ `DT-001`, tối thiểu ba chữ số, tiếp tục qua `DT-999` đến `DT-1000`. Không cho sửa hoặc tái sử dụng mã.
- Nếu số điện thoại hoặc email trùng với một đơn còn hiệu lực trên cùng chuyến, cảnh báo và hiển thị mã đơn liên quan trước khi lưu. Nhân viên có thể kiểm tra rồi chủ động tiếp tục tạo đơn.

### Danh sách và chi tiết

- Dùng dữ liệu thật. Khi chưa có đơn, hiển thị danh sách trống và nút **Thêm đơn đặt tour** theo quyền. Không tạo đơn mẫu trong cơ sở dữ liệu. Không liên kết giao dịch mẫu sang đơn thật theo mã trùng nhau.
- Bảng và chi tiết chỉ hiển thị nhãn trạng thái. Chi tiết có dòng **Giữ chỗ đến**. Khi còn dưới 2 giờ, đưa đơn vào bộ lọc **Sắp hết hạn**. Tự cập nhật khi hết hạn. Chưa gửi email hay thông báo tự động cho khách.
- Booking lưu lịch sử riêng của từng đơn, kể cả thao tác tự động với tác nhân là hệ thống. Không cho sửa hoặc xóa lịch sử. Chưa tích hợp Nhật ký quản trị chung.
- Cột **Mã đơn / Mã chuyến** hiển thị hai mã trên cùng một dòng. Các cột tiếp theo gồm tên người đặt, hành trình, ngày khởi hành, số khách, tổng tiền, trạng thái và menu thao tác. Có thể bật thêm ngày tạo, hạn giữ chỗ và nhân viên tạo đơn. Mặc định xếp đơn mới nhất trước.
- Chọn từng đơn hoặc cả trang để xuất CSV theo các cột đang hiển thị. Giữ lựa chọn khi chuyển trang, bỏ chọn khi đổi từ khóa, bộ lọc hoặc xuất xong.
- Tìm theo mã đơn, tên người đặt, số điện thoại hoặc email. Thanh công cụ lần lượt có Hành trình, Trạng thái, Ngày đặt và Ngày khởi hành. Hai bộ lọc ngày dùng cùng lịch chọn khoảng ngày với Nhật ký quản trị. Có thể sắp xếp tăng hoặc giảm theo ngày khởi hành, tổng tiền, ngày tạo và hạn giữ chỗ trên toàn bộ kết quả lọc trước khi phân trang. Không xác nhận hoặc hủy hàng loạt.
- Chọn đơn để mở bảng chi tiết trượt từ bên phải với ba tab. **Tổng quan** hiển thị người đặt, chuyến đi, chi phí, trạng thái, hạn giữ chỗ và ghi chú. **Hành khách** hiển thị danh sách và tiến độ cập nhật. **Lịch sử** hiển thị thời gian, người thao tác, nội dung, giá trị cũ và mới. Các thao tác phụ thuộc quyền và trạng thái đơn. Tab Thanh toán để sau.

### Tạo đơn và hành khách

- Tạo và sửa đơn dùng Sheet bên phải cùng chiều rộng với các trang quản trị khác. Nhóm các trường theo chuyến đi kèm số chỗ còn lại, người đặt, số khách và thành tiền từng nhóm, hạn giữ chỗ và ghi chú nội bộ. Cập nhật tổng tiền ngay khi đổi số lượng hoặc chi phí.
- Từ menu đơn, mở trực tiếp một modal Hành khách rộng tối đa 1.200 px. Nhập trực tiếp trên bảng gồm STT, họ và tên, ngày sinh, nhóm tuổi, giới tính, số điện thoại, ghi chú và thao tác bỏ người. Ghi chú là ô nhập một dòng ngay sau số điện thoại. Nút Lưu cập nhật cả danh sách một lần. Trong chi tiết đơn, danh sách chỉ cho xem.
- Mỗi đơn cần ít nhất một người lớn. Khi bổ sung hành khách, bắt buộc họ tên và nhóm tuổi. Ngày sinh, số điện thoại và ghi chú là tùy chọn. Giới tính gồm Nam, Nữ và Khác, mặc định là Khác khi chưa chọn. Cho phép sao chép thông tin khi người đặt cũng đi. Chưa thu thập CCCD hoặc hộ chiếu.
- Lưu mốc tuổi của hành trình khi tạo đơn. Nếu hành trình chưa cấu hình, dùng dưới 2 tuổi cho em bé, từ đủ 2 đến dưới 12 tuổi cho trẻ em và từ đủ 12 tuổi cho người lớn. Đổi cấu hình sau đó không ảnh hưởng đơn cũ. Khi có ngày sinh, kiểm tra nhóm tuổi tại ngày khởi hành. Nếu thiếu ngày sinh, nhân viên chọn nhóm tuổi.
- Số khách từng nhóm quyết định giá và số chỗ. Cho phép xác nhận trước khi đủ danh sách, hiển thị số hành khách đã cập nhật trên tổng số khách.

### Trạng thái và giữ chỗ

- Đơn tạo trước ngày khởi hành ở trạng thái **Chờ thanh toán** và giữ chỗ ngay. Đơn tạo trong ngày khởi hành phải được xác nhận ngay khi tạo bởi nhân viên có quyền xác nhận. Mỗi người lớn, trẻ em và em bé chiếm một chỗ. Số chỗ còn lại bằng sức chứa trừ số chỗ đã xác nhận và số chỗ đang giữ còn hạn. Không cho đặt vượt sức chứa kể cả khi nhiều nhân viên cùng tạo đơn.
- Đơn thủ công mặc định giữ chỗ 24 giờ kể từ khi tạo, tối đa đến 23:59 ngày trước ngày khởi hành theo giờ Việt Nam. Nhân viên có thể chọn hạn khác khi tạo và gia hạn trước khi hết hạn trong giới hạn này. Hết hạn, hệ thống tự chuyển đơn sang **Đã hủy**, trả chỗ và ghi lý do vào lịch sử.
- Nhân viên có quyền xác nhận thủ công đơn còn hạn. Khi chuyển sang **Đã xác nhận**, chỗ đang giữ chuyển thành chỗ đã xác nhận. Lưu người xác nhận, thời điểm và ghi chú. Trạng thái đơn độc lập với thanh toán. Xác nhận không tạo giao dịch hay ghi nhận doanh thu.
- Đơn **Đã hủy** không còn hiệu lực và trả lại toàn bộ chỗ.

### Giá trị đơn

- Lưu đơn giá từng nhóm tuổi theo lịch khởi hành tại thời điểm tạo đơn. Thay đổi giá lịch khởi hành chỉ áp dụng cho đơn mới. Không nhận khách thuộc nhóm chưa có giá. Giá 0 VNĐ là miễn phí.
- Tổng giá trị đơn bằng tổng số khách từng nhóm nhân với đơn giá tương ứng, trừ giảm giá và cộng phụ thu. Nhân viên nhập số tiền điều chỉnh kèm lý do, giữ nguyên đơn giá gốc. Chưa áp dụng mã khuyến mãi.

### Chỉnh sửa và đổi chuyến

- Đơn còn hiệu lực gồm đơn Chờ thanh toán còn hạn và đơn Đã xác nhận. Đến hết ngày khởi hành, nhân viên có thể sửa người đặt, thông tin và số lượng hành khách, điều chỉnh giá, đổi chuyến hoặc hủy đơn còn hiệu lực. Chỉ đơn Chờ thanh toán còn hạn mới được gia hạn.
- Thay đổi giá trị hoặc số chỗ của đơn Đã xác nhận phải có lý do và được ghi vào lịch sử. Sau ngày khởi hành, khóa chỉnh sửa và giữ nguyên trạng thái Đã xác nhận của các đơn đã xác nhận.
- Khi tăng số khách, kiểm tra đủ chỗ và dùng đơn giá đã lưu cho cả khách mới. Nhóm tuổi chưa có đơn giá trên đơn lấy giá hiện tại của chuyến và lưu lại. Khi giảm số khách, trả phần chỗ tương ứng.
- Trong **Sửa đơn đặt tour**, ô **Chuyến đi** cho phép đổi sang chuyến đang mở, còn đủ chỗ của cùng hành trình hoặc hành trình khác. Tính lại giá theo chuyến mới và hiển thị chênh lệch trước khi lưu. Giữ mã đơn và lịch sử chuyến cũ. Chỉ trả chỗ cũ nếu đổi thành công. Khi đổi hành trình, kiểm tra và lưu mốc tuổi của hành trình mới. Khi chỉ đổi lịch cùng hành trình, giữ mốc tuổi đã lưu trên đơn.
- Khi đổi chuyến, giữ giảm giá và phụ thu, kiểm tra lại tuổi theo ngày khởi hành mới với mốc đã lưu. Tổng giá trị đơn không được âm. Đơn chờ giữ hạn cũ hoặc rút ngắn đến hạn tối đa của chuyến mới nếu sớm hơn. Phải xác nhận đơn trước khi chuyển sang chuyến khởi hành hôm nay.

### Hủy đơn

- Khi hủy thủ công, nhân viên phải chọn lý do và có thể thêm ghi chú. Các lý do gồm khách yêu cầu hủy, khách không thanh toán, chuyến khởi hành bị hủy, tạo đơn nhầm hoặc trùng và lý do khác.
- Đơn Đã hủy chỉ được xem, không khôi phục. Thao tác **Tạo đơn từ đơn cũ** điền sẵn thông tin vào đơn mới và giữ nguyên đơn đã hủy.

### Lịch khởi hành

- Đóng chuyến ngăn nhận đơn mới, chuyển đơn đến và tăng số khách. Giữ nguyên hiệu lực các đơn hiện có. Vẫn cho xác nhận đơn còn hạn, hủy đơn hoặc chuyển khách sang chuyến khác.
- Khi có đơn còn hiệu lực, cho phép đổi giá, đóng hoặc mở chuyến và điều chỉnh sức chứa từ mức tổng số chỗ đang giữ còn hạn và đã xác nhận trở lên. Chặn đổi hành trình, đổi ngày và xóa chuyến. Muốn dời ngày cả đoàn, tạo lịch mới rồi chuyển các đơn sang lịch mới.
- Cột **Số chỗ còn lại** hiển thị số chỗ còn lại trên tổng sức chứa. Khi di chuột, hiển thị sức chứa, số chỗ đã xác nhận, đang giữ và còn lại. Hết chỗ không tự đóng chuyến. Chuyến đang mở có thể nhận đơn trở lại ngay khi có chỗ trống.

### Tổng quan

- Dùng dữ liệu thật cho số đơn, lượt khách, biểu đồ xu hướng đơn và lượt khách, trạng thái đơn, tỷ lệ lấp đầy, số chỗ xác nhận trên chuyến sắp khởi hành và Top 5 hành trình theo đơn xác nhận. Theo [quy ước Tổng quan](dashboard-overview.md), đếm mọi đơn tạo trong kỳ, chỉ cộng lượt khách của đơn đã xác nhận. Tỷ lệ lấp đầy dùng chỗ đã xác nhận trên sức chứa các chuyến khởi hành trong kỳ, không cộng chỗ đang giữ.
- Áp dụng cùng cách tính cho kỳ so sánh. Khi chưa có đơn, trả số đếm bằng 0 và hiển thị trạng thái trống phù hợp. Không dùng số liệu mẫu thay thế khi API lỗi. Giữ nhãn **Dữ liệu mẫu** trên phần thực thu và thanh toán còn dùng dữ liệu minh họa.

## Quyết định triển khai

### Quyền và contract liên quan

Dashboard dùng quyền truy cập trang `UI:dashboard/bookings`. BFF kiểm tra quyền từng thao tác trước khi gọi Booking. Administrator có đủ quyền, vai trò khác được cấp qua trang Phân quyền.

Hàng Đơn đặt tour dùng **Xem** để cấp quyền trang và đọc dữ liệu, **Tạo** để tạo đơn, **Sửa** để cấp hoặc thu hồi cùng lúc quyền cập nhật, xác nhận, hủy đơn, đổi chuyến và điều chỉnh giá. Cột **Xóa** để trống vì đơn đã hủy vẫn được lưu. Các mã bên dưới là quyền kiểm tra tại API.

| Quyền                      | Thao tác                                     |
| -------------------------- | -------------------------------------------- |
| `booking.get_all`          | Xem danh sách, chi tiết và lịch sử           |
| `booking.create`           | Tạo đơn                                      |
| `booking.update`           | Sửa thông tin, hành khách và gia hạn giữ chỗ |
| `booking.confirm`          | Xác nhận đơn                                 |
| `booking.cancel`           | Hủy đơn                                      |
| `booking.change_departure` | Đổi chuyến                                   |
| `booking.adjust_price`     | Giảm giá và phụ thu                          |

Dashboard gọi BFF qua HTTP. BFF chuyển yêu cầu qua gRPC đến Booking để đọc danh sách, chi tiết, lịch sử, kiểm tra trùng, tạo và thay đổi đơn, lấy thống kê theo kỳ. Booking quản lý đơn, lịch sử, liên kết tư vấn và số chỗ trong PostgreSQL. Thao tác đổi chuyến và cập nhật số chỗ phải thành công hoặc thất bại cùng nhau. Danh sách lịch khởi hành trả thêm số chỗ đang giữ, đã xác nhận và còn lại. Không phát sinh lệnh thu tiền khi xác nhận đơn.

### Tính nhất quán khi ghi dữ liệu

- Booking lưu mã đơn, người đặt, liên kết tài khoản và yêu cầu tư vấn nếu có, chuyến đi, số khách, danh sách hành khách, mốc tuổi, đơn giá, điều chỉnh giá, trạng thái và hạn giữ chỗ. Lưu lịch sử cùng thay đổi tương ứng. Khi tạo từ yêu cầu tư vấn, chỉ chuyển trạng thái tư vấn khi lưu đơn thành công.
- Kiểm tra sức chứa khi ghi dữ liệu, kể cả khi hai nhân viên đang xem cùng số chỗ trống. Khi xác nhận, gia hạn hoặc hủy do hết hạn, kiểm tra lại trạng thái và thời hạn để tránh vừa xác nhận vừa trả chỗ cho cùng một đơn.
- Áp dụng cách chống trùng khi tạo lịch khởi hành theo ADR 0004. Lần gửi lại cùng thao tác sau khi mất phản hồi dùng lại khóa và nhận kết quả đã lưu. Khi nhân viên chủ động tạo thêm đơn sau cảnh báo trùng liên hệ, đó là thao tác mới.

## Quyết định kiểm thử

Ưu tiên kết quả nhân viên quan sát được trên dashboard và dữ liệu đọc lại qua BFF. Không phụ thuộc cách chia component, câu truy vấn hay tên phương thức nội bộ.

- **Dashboard.** Kiểm tra tạo đơn từ Yêu cầu tư vấn, theo dõi đơn qua ba tab, đối chiếu số chỗ trên Lịch khởi hành và thống kê trên Tổng quan. Dùng cùng kỳ và mốc giờ Việt Nam khi so sánh. Kiểm tra trạng thái trống, lỗi và hiển thị theo quyền ở cả tiếng Việt và tiếng Anh.
- **HTTP của BFF.** Theo mẫu kiểm thử tạo lịch khởi hành và yêu cầu tư vấn, gửi yêu cầu với các bộ quyền khác nhau. Dùng dữ liệu Booking có sức chứa xác định và thời gian kiểm soát được để kiểm tra tranh chấp chỗ cuối và hết hạn. Đọc lại đơn, số chỗ và lịch sử sau cả thao tác thành công lẫn bị từ chối.

## Tiêu chí nghiệm thu

- [ ] Từ danh sách, nhân viên tạo được đơn cho khách có hoặc chưa có tài khoản và tìm lại được đơn bằng tìm kiếm và bộ lọc.
- [ ] Với một đoàn nhiều nhóm tuổi, nhân viên tạo được đơn cho một chuyến rồi bổ sung hành khách mà không buộc người đặt phải đi cùng.
- [ ] Tạo đơn từ yêu cầu tư vấn sử dụng được thông tin sẵn có và truy được yêu cầu gốc sau khi lưu.
- [ ] Nhân viên xem được chi tiết và lịch sử thay đổi của đơn, kể cả sau khi hủy.
- [ ] Chuyến có 10 chỗ, 4 chỗ đã xác nhận và 3 chỗ đang giữ còn 3 chỗ. Hai yêu cầu đặt đồng thời mỗi yêu cầu 2 chỗ chỉ có thể thành công một yêu cầu.
- [ ] Đơn tạo lúc 20:00 ngày 19/12 cho chuyến 20/12 chỉ giữ đến 23:59 ngày 19/12 theo giờ Việt Nam. Nếu còn đủ thời gian, hạn mặc định là 24 giờ. Gia hạn không vượt mốc tối đa. Đến hạn, đơn chờ tự hủy, trả chỗ và có lý do trong lịch sử.
- [ ] Tạo đơn trong ngày khởi hành cần cả quyền tạo và xác nhận, không phát sinh đơn chờ. Thiếu quyền thao tác thì giao diện ẩn thao tác và BFF từ chối yêu cầu tương ứng.
- [ ] Có thể đặt bằng họ tên và email khi thiếu số điện thoại. Thiếu cả hai kênh liên hệ thì không lưu được. Sửa liên hệ trên đơn không đổi tài khoản gốc.
- [ ] Đoàn đã nhập 12/20 hành khách vẫn xác nhận được, hiển thị đúng tiến độ và tính đủ 20 chỗ. Không cho tạo đoàn thiếu người lớn.
- [ ] Modal Hành khách hiển thị số đã nhập trên số đã đặt cho từng nhóm tuổi và cả đoàn, cho phép sao chép người đặt. Với 30 người, cuộn bảng vẫn thấy tiêu đề cột và thanh Đóng, Lưu. Đóng sẽ bỏ thay đổi chưa lưu. Khi lưu lỗi giữ dữ liệu đang nhập.
- [ ] Chọn mặc định nhóm tuổi còn chỗ, khóa nhóm đủ người và tính lại chỗ của chính khách đang sửa. Khi đủ số khách đã đặt, kể cả dòng trống, khóa cả hai cách thêm. Vẫn cho phép bỏ hành khách hoặc bỏ chọn người đặt.
- [ ] Đặt Ngày sinh trước Nhóm tuổi. Khi chọn hoặc đổi ngày sinh, tự tính và khóa nhóm tuổi theo mốc đã lưu trên đơn, tính cả sinh nhật đúng ngày khởi hành. Khi chưa nhập hoặc xóa ngày sinh, cho phép chọn nhóm thủ công. Báo lỗi bằng toast nếu vượt số khách đã đặt cho nhóm và chặn lưu đến khi sửa.
- [ ] Tìm và lọc đơn, bật các cột tùy chọn, mở ba tab chi tiết và xem thay đổi trước và sau. Form cập nhật tổng ngay khi đổi số khách, giảm giá hoặc phụ thu.
- [ ] Xác nhận thủ công lưu được người thao tác, thời điểm và ghi chú, không trừ chỗ lần thứ hai và không phát sinh giao dịch hay doanh thu.
- [ ] Em bé giá 0 VNĐ vẫn chiếm một chỗ. Khi chưa có giá em bé, không thể tạo đơn có em bé.
- [ ] Với 2 người lớn giá 7.900.000 VNĐ/người và 1 trẻ em giá 5.900.000 VNĐ, giảm 500.000 VNĐ và phụ thu 300.000 VNĐ có lý do, tổng đơn là 21.500.000 VNĐ kể cả sau khi lịch đổi giá.
- [ ] Thêm khách cùng nhóm tuổi giữ nguyên đơn giá cũ. Thêm nhóm tuổi chưa có giá trên đơn dùng giá hiện tại của chuyến. Từ chối tăng số khách nếu thiếu chỗ hoặc chuyến đã đóng.
- [ ] Đổi chuyến trong cùng hành trình và giữa hai hành trình hiển thị chênh lệch giá, giữ mã đơn và ghi lại hành trình, chuyến cũ và mới. Nếu chuyến mới hết chỗ lúc lưu hoặc hành khách không đáp ứng mốc tuổi, đơn và số chỗ cũ vẫn nguyên vẹn.
- [ ] Thiếu lý do thì không thể hủy thủ công hoặc thay đổi giá trị hay số chỗ của đơn đã xác nhận. Tạo đơn từ đơn đã hủy không làm thay đổi đơn gốc.
- [ ] Sau ngày khởi hành, không thể sửa, đổi chuyến hoặc hủy đơn. Đơn đã xác nhận vẫn được thống kê.
- [ ] Với 4 chỗ đã xác nhận và 3 chỗ đang giữ còn hạn, không thể giảm sức chứa xuống 6, đổi ngày, đổi hành trình hay xóa chuyến. Đóng chuyến vẫn cho xác nhận đơn còn hạn.
- [ ] Chuyến mở đủ 10 khách hiển thị 0/10 và vẫn mở. Khi trả 2 chỗ, bảng hiển thị 2/10 và thông tin chi tiết khớp với số chỗ thực tế.
- [ ] Hành trình có mốc người lớn 14 tuổi xếp khách 12 tuổi vào nhóm trẻ em. Đơn giữ mốc này sau khi hành trình sửa cấu hình. Hành trình chưa cấu hình dùng mốc 2 và 12 tuổi.
- [ ] Khi chưa có đơn, danh sách trống và các chỉ số đếm bằng 0. Tạo, hủy rồi tạo lại cho ra hai mã khác nhau. Giao dịch mẫu không mở đơn thật trùng mã.
- [ ] Hai đơn tạo từ cùng một yêu cầu đều liên kết hai chiều. Tạo thất bại không đổi trạng thái tư vấn. Hủy đơn giữ trạng thái Đã tư vấn.
- [ ] Trùng email hoặc số điện thoại trên cùng chuyến với đơn còn hiệu lực thì hiện mã đơn và cho phép tiếp tục. Đơn đã hủy không gây cảnh báo.
- [ ] Còn đúng 2 giờ chưa cảnh báo. Còn 119 phút thì lọc được đơn sắp hết hạn. Hết hạn tự cập nhật và ghi lịch sử hệ thống, không cho sửa hoặc xóa lịch sử.
- [ ] Đổi chuyến giữ các khoản điều chỉnh, kiểm tra nhóm tuổi và giới hạn thời gian giữ chỗ theo chuyến mới. Chặn tổng âm và chuyển đơn chưa xác nhận sang chuyến hôm nay.
- [ ] Tổng quan khớp số đơn thật ở cả ba trạng thái, biểu đồ, lượt khách, Top 5 và số chỗ đã xác nhận theo đúng kỳ. Thực thu và thanh toán mẫu vẫn có nhãn riêng.
- [ ] Gửi lại cùng thao tác tạo đơn sau khi mất phản hồi trả về cùng mã đơn, chỉ giữ chỗ một lần. Chủ động tạo thêm sau cảnh báo trùng thì nhận mã mới nếu còn đủ chỗ.
- [ ] Khi xác nhận sát hạn, đơn chỉ có một kết quả hợp lệ. Nếu đã xác nhận đúng hạn, chỗ vẫn được tính. Nếu hết hạn trước khi xác nhận, đơn bị hủy và chỉ trả chỗ một lần.

## Ngoài phạm vi

- Khách tự đặt tour trên website hoặc qua AI Agent, thanh toán trực tuyến, tự động ghi nhận doanh thu và hoàn tiền.
- Gửi thông báo tự động cho khách, tích hợp Nhật ký quản trị chung, mã khuyến mãi và thu thập giấy tờ tùy thân.
- Xóa, khôi phục, xác nhận hàng loạt hoặc hủy hàng loạt đơn.

## Ghi chú

Theo ADR 0007, Booking quyết định trạng thái đơn và giữ chỗ. Payment quản lý yêu cầu thanh toán và giao dịch nhận tiền khi tích hợp sau này. Trong phiên bản này, **Đã xác nhận** chỉ cho biết đoàn đã được nhận vào chuyến.
