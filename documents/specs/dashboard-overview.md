# Thống kê trên trang Tổng quan

**Status:** ready-for-agent

## Mục tiêu và phạm vi

### Vấn đề

Trang Tổng quan hiện giúp nhân viên tìm yêu cầu cần xử lý và chuyến sắp khởi hành. Người quản lý chưa thể xem số tiền thực thu, lượng đơn và lượt khách trong cùng một kỳ, so sánh với kỳ trước hay tìm hành trình đóng góp nhiều nhất. Một đơn có thể được tạo, thanh toán và khởi hành ở ba thời điểm khác nhau. Nếu dùng chung ngày khởi hành cho mọi chỉ số, người quản lý sẽ đọc sai kết quả từng kỳ.

### Giải pháp

Đặt kết quả kinh doanh theo kỳ ở đầu trang và giữ công việc điều hành hiện tại bên dưới. Người dùng chọn kỳ một lần để xem các thẻ chỉ số, biểu đồ và bảng xếp hạng tương ứng. Phần điều hành luôn trả lời câu hỏi hôm nay cần làm gì. Giai đoạn này hoàn thiện giao diện bằng API hiện có và dữ liệu mẫu được phân biệt rõ.

### Câu chuyện người dùng

1. Là người quản lý, tôi muốn thấy kết quả tháng này ngay khi mở trang để nắm tình hình kinh doanh.
2. Là người quản lý, tôi muốn chọn nhanh theo ngày, tháng, quý, năm hoặc một khoảng tùy ý để xem đúng giai đoạn cần đánh giá.
3. Là người quản lý, tôi muốn so sánh phần tháng đã qua với cùng giai đoạn tháng trước để đánh giá thay đổi trên khoảng thời gian tương đương.
4. Là người quản lý, tôi muốn nhận biết kỳ trước bằng 0 hoặc có thực thu âm để hiểu đúng ý nghĩa của mức thay đổi.
5. Là nhân viên tài chính, tôi muốn xem riêng tiền đã thu, tiền hoàn và thực thu để đối chiếu dòng tiền trong kỳ.
6. Là nhân viên tài chính, tôi muốn khoản hoàn thuộc kỳ hoàn tiền để theo dõi đúng số tiền ra trong từng kỳ.
7. Là người quản lý, tôi muốn đếm đơn theo ngày tạo và xem đủ ba trạng thái để biết bao nhiêu đơn đã được xác nhận, còn chờ thanh toán hoặc đã hủy.
8. Là nhân viên kinh doanh, tôi muốn xem số người trong các đơn đã xác nhận để biết lượng khách mà các đơn trong kỳ mang lại.
9. Là người quản lý, tôi muốn xem số tài khoản khách hàng mới để đánh giá mức tăng khách hàng độc lập với số người tham gia tour.
10. Là người quản lý, tôi muốn xem đường xu hướng nhỏ trên từng thẻ để nhận ra biến động ngay cả khi tổng số ít thay đổi.
11. Là người quản lý, tôi muốn chuyển giữa thực thu, đơn đặt tour và lượt khách trên cùng biểu đồ để so sánh hai kỳ theo từng chỉ số.
12. Là nhân viên kinh doanh, tôi muốn xem giá trị ở từng mốc trên biểu đồ để xác định thời điểm tăng hoặc giảm mạnh.
13. Là nhân viên kinh doanh, tôi muốn xem số lượng và tỷ lệ đơn theo trạng thái để nhận ra lượng đơn đang chờ thanh toán.
14. Là người quản lý, tôi muốn xếp hạng hành trình theo thực thu, đơn xác nhận hoặc yêu cầu tư vấn để phân biệt mức độ quan tâm với kết quả bán tour.
15. Là nhân viên tư vấn, tôi muốn xem trạng thái của các yêu cầu tiếp nhận trong kỳ để biết tỷ lệ đã tư vấn.
16. Là người điều hành, tôi muốn xem tỷ lệ lấp đầy theo ngày khởi hành để biết bao nhiêu chỗ trong kỳ đã được xác nhận.
17. Là nhân viên tư vấn, tôi muốn thấy yêu cầu mới, chưa phân công và cần liên hệ lại hôm nay khi đang xem số liệu tháng trước để không bỏ sót công việc.
18. Là nhân viên tư vấn, tôi muốn mở yêu cầu gần đây từ Tổng quan để tiếp tục xử lý cho khách.
19. Là người điều hành, tôi muốn xem sức chứa và số chỗ đã xác nhận khi có dữ liệu để chuẩn bị cho từng chuyến sắp đi.
20. Là nhân viên, tôi muốn đi từ một chỉ số đến danh sách hoặc chi tiết phù hợp để kiểm tra các bản ghi liên quan.
21. Là nhân viên, tôi muốn nhận ra dữ liệu mẫu ngay tại từng khối để tránh dùng nhầm số minh họa vào công việc thực tế.
22. Là người quản lý, tôi muốn số liệu mẫu nhất quán khi tải lại và đổi góc nhìn để đối chiếu các thẻ với biểu đồ.
23. Là người quản trị, tôi muốn quyền xem áp dụng cả cho các tab, chú thích và bảng xếp hạng để nhân viên chỉ thấy thông tin được phép đọc.
24. Là nhân viên chưa được cấp quyền xem thống kê, tôi muốn biết vì sao trang không có chỉ số để phân biệt với một kỳ chưa phát sinh dữ liệu.
25. Là nhân viên, tôi muốn phân biệt trạng thái tải, rỗng và lỗi để biết khi nào cần thử lại.
26. Là nhân viên, tôi muốn tải lại riêng phần gặp lỗi để tiếp tục làm việc với các phần còn lại.
27. Là nhân viên dùng điện thoại, tôi muốn đọc được các giá trị và chuyển tab trên màn hình hẹp để theo dõi tình hình khi di chuyển.
28. Là nhân viên, tôi muốn dùng Tổng quan với ngôn ngữ và chế độ sáng tối của dashboard để thao tác nhất quán giữa các trang.

## Hành vi mong muốn

### Phạm vi thời gian và nguồn dữ liệu

- Bộ lọc góc trên bên phải thay cho ngày hiện tại. Mặc định chọn **Tháng này**. Các lựa chọn khác gồm Hôm nay, 7 ngày qua, 30 ngày qua, Tháng trước, Quý này, Năm nay và khoảng ngày tùy chọn.
- Dùng giờ Việt Nam. Khi đổi kỳ, chỉ cập nhật phần kinh doanh. Phần điều hành vẫn phản ánh công việc tại thời điểm xem.

| Kỳ thống kê                                  | Kỳ so sánh                                                     |
| -------------------------------------------- | -------------------------------------------------------------- |
| Hôm nay                                      | Hôm qua đến cùng giờ                                           |
| 7 ngày qua, 30 ngày qua hoặc khoảng tùy chọn | Khoảng liền trước có cùng số ngày                              |
| Tháng này, Quý này, Năm nay                  | Từ đầu tháng, quý hoặc năm trước đến mốc tương ứng trong kỳ đó |
| Tháng trước                                  | Toàn bộ tháng liền trước tháng được chọn                       |

Khi giá trị kỳ trước dương, hiển thị phần trăm thay đổi. Khi kỳ trước bằng 0, hiển thị **Mới** nếu kỳ này có phát sinh và **0%** nếu cả hai giá trị bằng 0. Nếu thực thu kỳ trước âm, hiển thị chênh lệch bằng tiền.

Ưu tiên dữ liệu thực. Giữ các truy vấn thực cho phần điều hành. Khách hàng mới lấy thống kê theo kỳ từ Identity. Thống kê theo kỳ chưa có API phù hợp, như tư vấn, dùng dữ liệu mẫu có nhãn **Dữ liệu mẫu** ngay tại khối liên quan. Các khối cần dữ liệu mẫu dùng chung một tập dữ liệu trong 24 tháng gần nhất, ổn định khi tải lại trang và có biến động theo ngày, cuối tuần và mùa du lịch.

### Kết quả kinh doanh

Bốn thẻ đầu trang có biểu tượng, giá trị, phần trăm thay đổi so với kỳ trước và biểu đồ đường thu nhỏ.

| Thẻ            | Cách tính                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Thực thu       | Tiền đã thu trừ tiền đã hoàn theo ngày từng giao dịch thành công. Hiển thị riêng cả hai khoản. Bỏ qua giao dịch chờ thanh toán. |
| Đơn đặt tour   | Đếm đơn tạo trong kỳ ở cả ba trạng thái Đã xác nhận, Chờ thanh toán và Đã hủy.                                                  |
| Lượt khách     | Cộng số người trong các đơn tạo trong kỳ có trạng thái Đã xác nhận.                                                             |
| Khách hàng mới | Đếm tài khoản thuộc danh sách Khách hàng theo ngày tạo trong kỳ, kỳ trước và từng mốc biểu đồ theo giờ Việt Nam.                    |

Hàng biểu đồ đầu tiên trên desktop gồm hai khối.

- **Thống kê kinh doanh** chiếm khoảng 65% chiều ngang. Biểu đồ vùng có ba tab Thực thu, Đơn đặt tour và Lượt khách. Đường liền dùng màu chủ đạo của dashboard cho kỳ hiện tại, đường nét đứt cho kỳ trước. Trục thời gian tự chọn giờ, ngày hoặc tháng. Di chuột lên biểu đồ để xem giá trị chi tiết.
- **Trạng thái đơn đặt tour** dùng biểu đồ vành khuyên với tổng số đơn ở giữa. Chú thích hiển thị số lượng và tỷ lệ của từng trạng thái. Màu sắc theo badge trạng thái của dashboard.

Hàng kế tiếp gồm hai khối.

- **Top 5 hành trình** cho phép xếp hạng theo thực thu, số đơn đã xác nhận hoặc số yêu cầu tư vấn. Mỗi hàng có ảnh đại diện, tên hành trình, giá trị và thanh ngang thể hiện tương quan.
- **Thống kê yêu cầu tư vấn** hiển thị tổng số yêu cầu tiếp nhận trong kỳ, số lượng theo trạng thái Chưa tư vấn, Đang tư vấn, Đã tư vấn và tỷ lệ đã tư vấn. Chưa tính tỷ lệ chuyển đổi sang đơn đặt tour.

Phần kinh doanh còn có **Tỷ lệ lấp đầy**. Lấy tổng số chỗ đã xác nhận chia cho tổng sức chứa của các chuyến có ngày khởi hành trong kỳ.

### Hoạt động điều hành

- Giữ bốn thẻ Yêu cầu mới, Chưa phân công, Cần liên hệ lại hôm nay và Chuyến sắp khởi hành. Các thẻ này nhỏ gọn hơn thẻ kinh doanh và giữ liên kết đến trang nghiệp vụ tương ứng.
- Giữ bảng yêu cầu tư vấn gần đây và danh sách chuyến sắp khởi hành với các liên kết hiện có. Khi có dữ liệu đặt chỗ và đủ quyền, hiển thị số chỗ đã xác nhận trên tổng số chỗ, phần trăm và thanh tiến độ cho mỗi chuyến. Khi thiếu số chỗ đã xác nhận, chỉ hiển thị sức chứa ở phần thông tin chỗ. Không gắn số đặt chỗ mẫu vào chuyến thực.

### Giao diện và tương tác

- Dùng Card, Button, Select, Calendar, Badge và Chart hiện có. Giữ màu xanh đậm, kiểu chữ, đường viền và bo góc của dashboard. Hạn chế hiệu ứng, đảm bảo biểu đồ dễ đọc ở cả giao diện sáng và tối. Hỗ trợ tiếng Việt và tiếng Anh.
- Desktop hiển thị bốn thẻ kinh doanh trên một hàng và biểu đồ theo hai cột. Tablet hiển thị hai thẻ mỗi hàng. Mobile xếp biểu đồ theo một cột và dùng hai thẻ mỗi hàng nếu đủ chỗ, nếu thiếu chỗ thì dùng một thẻ.
- Từng khối hiển thị Skeleton khi tải, trạng thái trống khi không có dữ liệu và nút thử lại riêng khi API gặp lỗi. Không thay kết quả rỗng hoặc lỗi của API thực bằng dữ liệu mẫu.
- Chỉ bật liên kết khi người dùng có quyền, trang đích hỗ trợ thao tác và dữ liệu tương ứng tồn tại. Giữ nguyên chức năng lọc của các trang khác.

| Thành phần                          | Đích khi nhấn                         |
| ----------------------------------- | ------------------------------------- |
| Thực thu                            | Thanh toán & hoàn tiền                |
| Đơn đặt tour                        | Danh sách đơn đặt tour                |
| Lượt khách                          | Đơn đặt tour đã xác nhận              |
| Khách hàng mới                      | Danh sách tài khoản khách hàng        |
| Hành trình trong Top 5              | Chi tiết hành trình thực              |
| Trạng thái trên biểu đồ vành khuyên | Danh sách đơn theo trạng thái đã chọn |

## Quyết định triển khai

- Mở rộng màn hình Tổng quan hiện có. Các khối kinh doanh dùng chung kỳ thống kê, kỳ so sánh và quyền của phiên đăng nhập. Các truy vấn điều hành giữ phạm vi hiện tại khi đổi kỳ.
- Dùng bộ chọn khoảng ngày theo cách trang Nhật ký quản trị đang làm. Dùng Chart chung và Recharts cho biểu đồ. Giữ ngôn ngữ đang chọn khi mở trang nghiệp vụ.
- Tách dữ liệu mẫu khỏi truy vấn thực. Mỗi đơn mẫu cần phân biệt ngày tạo đơn, ngày khởi hành và thời điểm từng khoản thu hoặc hoàn thành công. Ghép giao dịch với đơn và chuyến tương ứng để một khoản hoàn ở kỳ sau không làm thay đổi thực thu kỳ trước.
- Dùng cùng tập đơn tạo trong kỳ cho thẻ Đơn đặt tour, biểu đồ xu hướng đơn và biểu đồ trạng thái. Tính Lượt khách từ phần đã xác nhận của tập này. Tính Tỷ lệ lấp đầy theo các chuyến khởi hành trong kỳ, kể cả khi đơn được tạo từ kỳ trước.
- Giữ cơ chế truy vấn hiện có. Thao tác thử lại của người dùng chỉ làm mới khối gặp lỗi, tránh thêm một tầng tự động thử lại.

### Quyền và contract liên quan

- Chỉ hiển thị các khối người dùng có quyền xem. Bố cục tự thu gọn khi ẩn khối. Áp dụng cùng nguyên tắc cho dữ liệu mẫu.
- Giữ quyền truy cập trang Tổng quan. Với yêu cầu tư vấn và lịch khởi hành, tiếp tục yêu cầu cả quyền vào trang nghiệp vụ và quyền đọc danh sách tương ứng trước khi truy vấn. Giữ nguyên dữ liệu trả về của API tổng quan tư vấn và danh sách chuyến đang mở từ hôm nay.
- Áp dụng quyền cho từng thẻ, tab, tiêu chí xếp hạng và thông tin chi tiết trên biểu đồ. Nếu không có quyền xem bất kỳ khối nào, hiển thị thông báo cho người dùng.

| Quyền xem hiện có                   | Phạm vi hiển thị                                                   |
| ----------------------------------- | ------------------------------------------------------------------ |
| Thanh toán & hoàn tiền              | Thực thu, tổng tiền đã thu và tiền hoàn                            |
| Đơn đặt tour                        | Số đơn, trạng thái đơn và lượt khách                               |
| Tài khoản khách hàng                | Khách hàng mới                                                     |
| Yêu cầu tư vấn                      | Thống kê theo kỳ và phần điều hành tư vấn                          |
| Lịch khởi hành                      | Chuyến sắp khởi hành và sức chứa                                   |
| Lịch khởi hành và Đơn đặt tour      | Tỷ lệ lấp đầy và số chỗ đã xác nhận                                |
| Hành trình và quyền xem từng chỉ số | Top 5 theo thực thu, đơn đã xác nhận hoặc yêu cầu tư vấn tương ứng |

## Kiểm chứng

Nghiệm thu qua một điểm chung là trang Tổng quan trong phiên đăng nhập của nhân viên. Kiểm tra những gì người dùng đọc và thao tác được, gồm giá trị, nhãn, trạng thái, liên kết và trang đích. Tránh ràng buộc kiểm thử với cách chia component, cấu trúc SVG hoặc cách lưu trạng thái.

- **Quyền và ngôn ngữ.** Kế thừa kiểm thử truy cập dashboard hiện có, dùng trang Next.js với phản hồi BFF mô phỏng, thay đổi quyền trong phiên và kiểm tra nội dung cùng liên kết trả về ở cả hai ngôn ngữ. Bao gồm trường hợp chỉ được vào Tổng quan, có quyền vào trang nghiệp vụ nhưng thiếu quyền đọc, thiếu quyền tài chính và đủ quyền.
- **Kết quả kinh doanh.** Dùng mốc giờ Việt Nam cố định và dữ liệu có kết quả tính trước. Đối chiếu thẻ, biểu đồ, Top 5, thống kê tư vấn và tỷ lệ lấp đầy sau mỗi lần đổi kỳ. Đặt ngày tạo đơn, thu tiền, hoàn tiền và khởi hành ở các kỳ khác nhau.
- **Tương tác và điều hành.** Kiểm tra ngay trên trang sau khi dữ liệu được tải. Đổi khoảng ngày, chuyển tab, xem chi tiết từng mốc, đổi tiêu chí xếp hạng và mở liên kết. Mô phỏng một nguồn dữ liệu điều hành gặp lỗi rồi phục hồi để kiểm tra nút thử lại. Đối chiếu bố cục và khả năng đọc trên các kích thước màn hình ở hai chế độ màu.

### Tiêu chí nghiệm thu

- [ ] Khi vào trang, người dùng thấy kết quả kinh doanh tháng này và biểu đồ trong phạm vi quyền của mình.
- [ ] Khi chọn kỳ khác, số liệu kinh doanh và kỳ so sánh thay đổi đồng bộ. Số yêu cầu cần liên hệ lại hôm nay và chuyến sắp khởi hành vẫn tính theo ngày hiện tại.
- [ ] Đơn đã xác nhận cho 5 người tạo ngày 28/11, thu tiền ngày 02/12 và khởi hành ngày 15/12 đóng góp 1 đơn và 5 lượt khách vào tháng 11. Tháng 12 ghi nhận khoản thu và 5 chỗ đã xác nhận.
- [ ] Nếu tháng 11 thu thành công 10 triệu đồng và tháng 12 hoàn 3 triệu đồng, thực thu của hai tháng lần lượt là 10 triệu và âm 3 triệu đồng khi không có giao dịch khác. Khoản chờ thanh toán không ảnh hưởng kết quả.
- [ ] Khi đổi tab biểu đồ kinh doanh, trục, chú thích và giá trị chi tiết khớp chỉ số đã chọn. Tổng số đơn của ba trạng thái bằng số trên thẻ Đơn đặt tour.
- [ ] Khi đổi tiêu chí xếp hạng, danh sách hiển thị tối đa 5 hành trình theo đúng tiêu chí. Tỷ lệ đã tư vấn dùng tổng yêu cầu tiếp nhận trong kỳ làm mẫu số.
- [ ] Người dùng vẫn mở được danh sách và chi tiết từ phần điều hành theo quyền hiện có.
- [ ] Ngày 12/12, chọn Tháng này sẽ đối chiếu 01/12–12/12 với 01/11–12/11. Chọn Tháng trước sẽ đối chiếu toàn bộ tháng 11 với toàn bộ tháng 10.
- [ ] Khi kỳ trước bằng 0, thẻ hiển thị Mới hoặc 0% theo giá trị kỳ này. Khi thực thu kỳ trước âm, thẻ hiển thị chênh lệch bằng tiền.
- [ ] Thẻ Khách hàng mới dùng số liệu Identity của hai kỳ. Kỳ trống hiển thị 0, lỗi tải có nút thử lại. API thống kê chỉ trả số tổng hợp và yêu cầu quyền xem khách hàng.
- [ ] Người dùng nhận biết được phần nào dùng dữ liệu mẫu. Trong cùng kỳ và cùng ngày, tải lại trang giữ nguyên số liệu mẫu. Các giá trị khớp giữa thẻ, biểu đồ và bảng xếp hạng.
- [ ] Chuyến thực chỉ có sức chứa sẽ không hiện số chỗ đã đặt hay thanh tiến độ. Hai chuyến có 4/10 và 20/20 chỗ đã xác nhận trong kỳ cho tỷ lệ lấp đầy chung 80%.
- [ ] Liên kết chỉ mở đích tương ứng khi đích hỗ trợ thao tác. Không dẫn từ hành trình mẫu đến chi tiết hành trình thực không liên quan.
- [ ] Khi thiếu quyền xem một khối, trang ẩn khối đó và không để lại khoảng trống cố định.
- [ ] Khi thiếu quyền tài chính, không thấy thực thu, tiền thu hay tiền hoàn ở bất kỳ khối nào. Khi không có quyền xem thống kê, trang hiển thị thông báo.
- [ ] Người chỉ có quyền xem lịch khởi hành thấy chuyến và sức chứa nhưng không thấy tỷ lệ lấp đầy. Người có quyền xem Hành trình và tư vấn nhưng thiếu quyền đặt tour và tài chính chỉ được xếp hạng theo số yêu cầu tư vấn.
- [ ] Mỗi khối có trạng thái tải, rỗng và lỗi phù hợp. Thử lại một khối bị lỗi không làm mất dữ liệu của khối khác.
- [ ] Ở cả hai ngôn ngữ và giao diện sáng, tối, người dùng đọc được giá trị và thao tác được với bộ lọc, tab và biểu đồ trên desktop, tablet và mobile.

## Ngoài phạm vi

- Thay đổi backend, cơ sở dữ liệu, xác thực, quyền hiện có hoặc bổ sung API thống kê.
- Triển khai nghiệp vụ đặt tour, thu tiền, hoàn tiền hoặc bổ sung bộ lọc cho các trang đích.
- Tính tỷ lệ chuyển đổi từ tư vấn sang đặt tour khi chưa có liên kết giữa yêu cầu và đơn.
- Thay đổi giao diện chung của các trang khác trong dashboard.

## Ghi chú

**Thực thu** phản ánh tiền thu và hoàn theo thời điểm giao dịch thành công. Giá niêm yết của chuyến và giá trị đơn chờ thanh toán không phải khoản đã thu. **Khách hàng mới** đếm tài khoản, còn **Lượt khách** đếm người trong đơn đã xác nhận. Vì vậy, một tài khoản đặt tour cho năm người có thể đóng góp năm lượt khách.
