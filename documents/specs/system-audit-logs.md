# Nhật ký hệ thống

**Status:** resolved

Đã đối chiếu 17 tiêu chí trên môi trường kiểm thử. [Kết quả và phạm vi kiểm chứng](../../server/README.md#đối-chiếu-17-tiêu-chí-nhật-ký-hệ-thống) ghi rõ các trường hợp đã chạy và giới hạn của kiểm thử.

## Mục tiêu và phạm vi

### Vấn đề

Khi một phiếu tư vấn đã đóng và một đơn đặt tour vừa được tạo, người quản lý cần biết hai thay đổi có đến từ cùng một thao tác hay không. Khi đơn bị hủy đúng lúc nhân viên đang sửa, họ cần biết ai đã hủy và vì sao. **Nhật ký quản trị** hiện chỉ hiển thị chín loại thao tác về vai trò và tài khoản. Lịch sử từng đơn nằm riêng trong Booking, còn các sự kiện thanh toán chưa xuất hiện trên màn hình này.

### Giải pháp

Đổi tên trang tại `/dashboard/audit-logs` thành **Nhật ký hệ thống**. Người có quyền xem tra cứu được tác nhân, thời điểm, đối tượng và thay đổi thực tế trên nhiều phân hệ. Mã xử lý liên kết các mục phát sinh từ cùng một thao tác. Giữ lịch sử cũ, chuyển tiếp các sự kiện đang chờ và ghi các nhóm thao tác mới từ khi triển khai.

Khi Kafka hoặc Audit gián đoạn, người dùng vẫn hoàn tất được thao tác nếu hệ thống đã lưu cả thay đổi và sự kiện chờ gửi. Sau phục hồi, mỗi thay đổi xuất hiện một lần với thời điểm ban đầu.

### Câu chuyện người dùng

1. Là quản trị viên, tôi muốn xem thay đổi của nhiều phân hệ trên cùng một trang để lần theo một vụ việc từ đầu đến cuối.
2. Là người xem nhật ký, tôi muốn biết ai đã làm gì, lúc nào và trên đối tượng nào để xác định đúng thay đổi cần kiểm tra.
3. Là người xem nhật ký, tôi muốn phân biệt nhân viên, khách hàng, khách chưa đăng nhập và hệ thống tự động để biết nguồn gốc của từng thay đổi.
4. Là quản lý, tôi muốn phân biệt người đổi phân công với người được phân công để liên hệ đúng người khi cần làm rõ.
5. Là người xem nhật ký, tôi muốn tìm theo tên hiển thị hoặc mã đối tượng để tra cứu ngay cả khi nhiều đối tượng trùng tên.
6. Là người phụ trách hỗ trợ, tôi muốn tìm theo mã xử lý để thấy các đối tượng cùng thay đổi trong một lần thao tác.
7. Là người xem nhật ký, tôi muốn kết hợp khoảng ngày, hành động, phân hệ và loại tác nhân để thu hẹp kết quả.
8. Là người xem nhật ký, tôi muốn xem số lượng theo hành động và sắp xếp toàn bộ kết quả đã lọc để so sánh hoạt động qua nhiều trang.
9. Là người xem nhật ký, tôi muốn đọc danh sách và chi tiết trước và sau bằng tiếng Việt hoặc tiếng Anh để hiểu đúng thay đổi theo ngôn ngữ đang dùng.
10. Là người xem nhật ký, tôi muốn lọc riêng mục cũ chưa phân loại và thấy tên gốc để tránh nhầm vai trò hiện tại với vai trò lúc thao tác.
11. Là người phụ trách phân quyền, tôi muốn tra lại việc tạo, sửa, đổi trạng thái và xóa vai trò để biết quyền truy cập đã thay đổi ra sao.
12. Là quản trị viên, tôi muốn xem việc tạo tài khoản, sửa hồ sơ, đổi vai trò, khóa, mở khóa và xóa tài khoản để kiểm tra vòng đời tài khoản.
13. Là quản lý chăm sóc khách hàng, tôi muốn thấy khi nào nhân viên hỗ trợ được phân công hoặc thay đổi để đối chiếu việc bàn giao.
14. Là nhân viên hỗ trợ, tôi muốn phân biệt yêu cầu đăng ký với lần xác minh và tạo tài khoản để biết khách đã hoàn tất bước nào.
15. Là quản trị viên, tôi muốn phân biệt lần mời đầu, gửi lại lời mời và chấp nhận lời mời để biết tài khoản đã được kích hoạt hay chưa.
16. Là nhân viên hỗ trợ, tôi muốn xem kết quả cuối cùng của từng yêu cầu gửi email xác minh hoặc lời mời để tránh nhầm lần thử tự động với lần gửi lại chủ động.
17. Là quản trị viên, tôi muốn biết khi nào tài khoản được tạo hoặc liên kết qua Google để giải thích thay đổi cách đăng nhập.
18. Là quản trị viên, tôi muốn thấy đăng nhập và đăng xuất thành công để kiểm tra hoạt động của tài khoản mà không bị nhiễu bởi các lần làm mới phiên.
19. Là chủ tài khoản, tôi muốn việc khôi phục chỉ để lại dấu vết khi mật khẩu thực sự đổi để giữ riêng tư cho các yêu cầu chưa hoàn tất.
20. Là người quản lý website, tôi muốn biết ai đã sửa cài đặt và những trường nào thay đổi để điều tra sai lệch trên trang công khai.
21. Là người biên tập, tôi muốn tra cứu từng bản nháp của trang nội dung và hành trình theo ngôn ngữ và số phiên bản để xác định lần sửa liên quan.
22. Là người duyệt nội dung, tôi muốn loại các lần lưu nháp khỏi kết quả để tập trung vào các lần đăng và gỡ đăng.
23. Là người quản lý website, tôi muốn thấy việc tạo, đổi người phụ trách, xóa mềm và khôi phục trang để giải thích tình trạng hiện tại của trang.
24. Là người quản lý nội dung, tôi muốn thấy một lần xác nhận cho mỗi ảnh đã sẵn sàng để phân biệt ảnh đã tải thành công với yêu cầu cấp chữ ký.
25. Là người quản lý hành trình, tôi muốn tra cứu việc tạo, thay đổi mốc tuổi và xóa hành trình để biết quy tắc áp dụng cho khách đã đổi khi nào.
26. Là điều hành viên, tôi muốn xem từng chuyến được tạo, sửa, mở, đóng hoặc xóa để kiểm tra lịch khởi hành sau thao tác hàng loạt.
27. Là quản lý tư vấn, tôi muốn theo dõi phiếu từ lúc tiếp nhận qua website hoặc dashboard đến khi được sửa, phân công, đóng hoặc xóa để xác định tiến độ xử lý.
28. Là nhân viên tư vấn, tôi muốn đối chiếu việc tạo đơn và đóng phiếu qua cùng mã xử lý để kiểm tra việc chuyển phiếu thành đơn.
29. Là điều hành viên, tôi muốn tìm theo mã đơn sau khi đổi chuyến để theo dõi các lần sửa người đặt tour, hành khách, số khách và giá.
30. Là điều hành viên, tôi muốn phân biệt gia hạn, xác nhận, hủy thủ công và tự hủy vì hết hạn để giải thích trạng thái của đơn.
31. Là nhân viên phụ trách đơn, tôi muốn tiếp tục xem tab Lịch sử của từng đơn để tra cứu chi tiết theo cách đang dùng.
32. Là nhân viên đối soát, tôi muốn tra cứu từng yêu cầu thanh toán từ lúc tạo đến khi thành công, bị hủy hoặc hết hạn để kiểm tra các lần cấp lại yêu cầu.
33. Là nhân viên đối soát, tôi muốn phân biệt giao dịch nhận tiền với yêu cầu thanh toán để lần theo trường hợp tiền về nhưng giao dịch còn cần đối soát.
34. Là quản lý thanh toán, tôi muốn biết nhân viên nào đã đồng bộ hoặc hoàn tất đối soát để phân biệt thao tác thủ công với webhook và tác vụ nền.
35. Là quản lý, tôi muốn mỗi đối tượng thực sự thay đổi có một mục riêng để biết chính xác kết quả của thao tác hàng loạt.
36. Là người xem nhật ký, tôi muốn bỏ qua yêu cầu bị từ chối, lưu không đổi và giao dịch đã hoàn tác để lịch sử phản ánh đúng dữ liệu đã lưu.
37. Là khách hàng, tôi muốn thông tin cá nhân, hành khách và thanh toán được bảo vệ để việc tra cứu nhật ký không làm lộ dữ liệu riêng tư.
38. Là quản trị viên, tôi muốn giữ quyền xem trang và quyền đọc dữ liệu hiện có để kiểm soát truy cập khi mở rộng phạm vi nhật ký.
39. Là nhân viên, tôi muốn tiếp tục làm việc khi đường truyền nhật ký gián đoạn để hoàn tất các thao tác có thể lưu an toàn.
40. Là người xem nhật ký, tôi muốn sự kiện đến muộn giữ đúng thời điểm ban đầu và chỉ xuất hiện một lần để đối chiếu đúng trình tự nghiệp vụ.
41. Là người vận hành, tôi muốn các sự kiện đang chờ tiếp tục được gửi sau khi chuyển đổi hoặc khởi động lại để tránh khoảng trống trong lịch sử.
42. Là người vận hành, tôi muốn nhận cảnh báo khi một sự kiện chưa được xác nhận sau nhiều lần thử để kịp kiểm tra sự cố.
43. Là người vận hành, tôi muốn giữ lại sự kiện bị từ chối vĩnh viễn để điều tra trong khi các sự kiện hợp lệ khác tiếp tục được xử lý.

## Hành vi mong muốn

### Khi nào ghi một mục

- Ghi theo thay đổi đã lưu tại service sở hữu nghiệp vụ. Bỏ qua lượt xem, từ chối, giao dịch hoàn tác, lưu không đổi và yêu cầu phát lại đã xử lý. Nếu một yêu cầu bị từ chối sau khi hệ thống đã lưu một thay đổi độc lập, vẫn ghi thay đổi đó.
- Một thao tác thay đổi nhiều đối tượng tạo một mục cho mỗi đối tượng thực sự đổi. Mỗi mục có mã sự kiện riêng, cùng mã xử lý cho cả thao tác. Thời điểm là lúc thay đổi xảy ra, kể cả khi sự kiện đến muộn.
- Phân biệt nhân viên, khách hàng, khách chưa đăng nhập và hệ thống tự động. Lấy danh tính đã xác thực của người thao tác. Người phụ trách được chỉ định có thể khác người thực hiện. Không gán tài khoản giả cho khách chưa đăng nhập hoặc hệ thống.
- Với dữ liệu cũ, giữ tên và mã người thực hiện. Nếu thiếu loại tác nhân tại thời điểm thao tác, hiển thị và cho lọc **Chưa phân loại**. Không suy ngược từ vai trò hiện nay.

### Thao tác theo phân hệ

- **Đăng ký và lời mời.** Ghi **Yêu cầu đăng ký** theo mã yêu cầu khi Identity lưu yêu cầu gửi thư. Ghi **Xác minh và tạo tài khoản** khi xác minh thành công và lưu tài khoản. Lời mời đầu tiên tạo một mục tạo tài khoản kèm hình thức mời. Gửi lại và chấp nhận lời mời là hai thao tác riêng.
- **Tài khoản và phiên.** Ghi đặt lại mật khẩu thành công, tạo hoặc liên kết tài khoản qua Google, đăng nhập và đăng xuất thành công. Bỏ qua làm mới phiên, yêu cầu quên mật khẩu và đăng xuất lặp không xóa thêm phiên.
- **Email tài khoản.** Ghi kết quả **Đã gửi** hoặc **Gửi thất bại** khi Identity lưu kết quả cuối cùng của yêu cầu gửi email xác minh đăng ký, xác nhận Google và lời mời. Trạng thái **Đã gửi** có nghĩa nhà cung cấp đã tiếp nhận thư. Bỏ qua các lần thử trung gian và toàn bộ kết quả thư khôi phục mật khẩu.
- **Website.** Ghi cập nhật cài đặt, tạo trang, lưu nháp, đăng, gỡ đăng, xóa mềm, khôi phục và thay đổi người phụ trách. Xóa mềm trang gỡ cả hai ngôn ngữ vẫn là một thao tác trên trang.
- **Hành trình và lịch khởi hành.** Ghi tạo, lưu nháp, đăng, thay đổi hoặc xóa mốc tuổi và xóa hành trình. Ghi tạo, sửa, đổi trạng thái và xóa chuyến. Với cả trang nội dung và hành trình, ghi từng phiên bản nháp thực sự thay đổi kèm ngôn ngữ, số phiên bản, không sao chép nội dung.
- **Tư vấn.** Ghi tạo phiếu từ website và dashboard, cập nhật thông tin, trạng thái, người phụ trách, đóng phiếu khi tạo đơn và xóa phiếu.
- **Đơn đặt tour.** Ghi tạo, sửa người đặt, hành khách, số khách, điều chỉnh giá, đổi chuyến, gia hạn giữ chỗ, xác nhận, hủy thủ công và tự hủy khi hết hạn. Dùng mã đơn để tra cứu. Không sao chép dữ liệu hành khách từ lịch sử riêng.
- **Thanh toán.** Ghi khi tạo yêu cầu thanh toán và khi yêu cầu bị hủy, hết hạn hoặc thành công. Với giao dịch nhận tiền, ghi lúc tiếp nhận và các thay đổi sang **Cần đối soát** hoặc **Đã đối soát**. Đồng bộ thủ công có thay đổi ghi nhân viên khởi chạy. Webhook và tác vụ tự động ghi hệ thống. Bỏ qua lần đồng bộ không phát sinh thay đổi. Chỉ dùng mã nội bộ, trạng thái và lý do chuẩn hóa, loại bỏ số tiền, thông tin ngân hàng và ghi chú tự do.

### Tra cứu

Giữ bảng, phân trang, sắp xếp và chi tiết trước/sau bằng tiếng Việt và tiếng Anh. Bên cạnh ngày và hành động, cho lọc theo phân hệ, loại tác nhân và loại trừ lưu nháp. Tìm theo tên hiển thị, mã đối tượng và mã xử lý. Áp dụng điều kiện lọc và sắp xếp trên toàn bộ kết quả trước khi phân trang. Số lượng theo hành động phản ánh phạm vi lọc.

## Quyết định triển khai

### Trách nhiệm của tám ứng dụng

| Ứng dụng     | Trách nhiệm trong luồng nhật ký                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identity     | Chuyển Outbox nhật ký hiện tại sang Kafka. Bổ sung sự kiện tài khoản, phiên, kết quả email, cài đặt và trang nội dung.                           |
| Booking      | Lưu các sự kiện về tư vấn, hành trình, lịch khởi hành và đơn đặt tour cùng giao dịch nghiệp vụ trong PostgreSQL. Duy trì lịch sử riêng từng đơn. |
| Payment      | Lưu sự kiện nhật ký có tác nhân cùng thay đổi thanh toán. Giữ nguyên các sự kiện Kafka phục vụ thanh toán và đối soát.                           |
| Media        | Ghi khi ảnh lần đầu chuyển từ chờ sang sẵn sàng. Cấp chữ ký và xác nhận lặp không sinh mục mới.                                                  |
| Notification | Tiếp tục chuyển thư tới nhà cung cấp. Identity ghi kết quả cuối cùng đã lưu để mỗi yêu cầu chỉ có một kết quả gửi.                               |
| BFF          | Truyền danh tính đã xác thực và mã xử lý đến service sở hữu thao tác. Kiểm tra quyền đọc và chuyển điều kiện tra cứu đến Audit.                  |
| Audit        | Nhận, kiểm tra, lưu, chống trùng và phản hồi qua Kafka. Phục vụ truy vấn qua gRPC. Việc ghi, xác nhận và đọc nhật ký không tự sinh thêm nhật ký. |
| AI Agent     | Chưa có thao tác nghiệp vụ thực thi để ghi nhận.                                                                                                 |

Giữ chín hành động hiện có gồm tạo, sửa và xóa vai trò, cùng với tạo tài khoản, sửa hồ sơ, đổi vai trò, khóa, mở khóa và xóa tài khoản. Sửa vai trò bao gồm thay đổi quyền và trạng thái. Sửa hồ sơ bao gồm thay đổi phân công hỗ trợ. Lịch sử cũ và sự kiện mới cùng xuất hiện trong một kết quả tra cứu.

### Quyền và contract liên quan

- Giữ `UI:dashboard/audit-logs` ở trang và `audit.get_all` tại API. BFF tiếp tục phục vụ `GET /audit/events` và gọi `ListAuditEvents` qua gRPC.
- Bổ sung loại tác nhân, phân hệ và mã xử lý cho kết quả tra cứu. Cho phép tác nhân không có mã tài khoản khi là khách chưa đăng nhập hoặc hệ thống. Giữ mã, tên hiển thị, loại đối tượng, hành động, thời điểm xảy ra và chi tiết thay đổi phù hợp từng nghiệp vụ. Bổ sung mã tra cứu nghiệp vụ như mã đơn khi có.
- Mở rộng đồng bộ điều kiện lọc, tìm kiếm, nhãn sắp xếp và kiểm tra dữ liệu giữa Audit, BFF và dashboard. Hỗ trợ trang kết quả chứa cả sự kiện cũ lẫn mới. Giữ cách phân trang và thống kê theo hành động hiện có.
- Bổ sung thông tin người thao tác cho các lệnh ghi còn thiếu, gồm cập nhật cài đặt, biên tập trang và hành trình, sửa lịch khởi hành và phiếu tư vấn. Không lấy người phụ trách, tên người liên hệ hay thông tin tự khai trên biểu mẫu làm danh tính đã xác thực.
- Chọn trường an toàn tại nguồn trước khi lưu sự kiện chờ gửi. Chỉ giữ định danh, tên hiển thị cần thiết, tên trường thay đổi và các giá trị an toàn trước và sau thay đổi, chẳng hạn trạng thái. Với dữ liệu riêng tư chỉ báo trường đã thay đổi. Loại bỏ mật khẩu, token, chữ ký, thông tin liên hệ, chi tiết hành khách, nội dung thư, thông tin ngân hàng và nội dung thô của yêu cầu. Không sao chép toàn bộ sự kiện thanh toán hoặc lịch sử đơn vào nhật ký chung.

### Giao nhận và phục hồi

1. Service nguồn lưu thay đổi và sự kiện nhật ký chờ gửi trong cùng giao dịch. Nếu lưu sự kiện thất bại, hoàn tác thay đổi. Khi Kafka tắt hoặc gián đoạn, giao dịch đã lưu vẫn thành công và sự kiện chờ gửi lại. Sau chuyển đổi, Kafka là đường ghi duy nhất.
2. Dùng thư viện Kafka hiện có theo ADR 0006. Mã thông điệp `messageId` của sự kiện nhật ký bằng `eventId`. Giữ nguyên mã xử lý `processId`, thời điểm nghiệp vụ và nội dung gốc qua các lần gửi. Dùng mã đối tượng làm khóa phân vùng. Áp dụng cả với sự kiện còn chờ của Identity.
3. Audit kiểm tra nguồn, loại tác nhân, hành động, đối tượng và dữ liệu thay đổi. Khi lưu thành công, Audit xác nhận qua Kafka về đúng nguồn và đúng mã sự kiện theo ADR 0008. Cùng mã và cùng nội dung thì xác nhận lại mà không tạo mục thứ hai. Cùng mã khác nội dung thì từ chối và giữ nguyên bản đã lưu.
4. Nguồn chỉ xóa mục chờ sau khi nhận xác nhận hợp lệ từ Audit. Xác nhận của broker, phản hồi sai mã hoặc sai nguồn đều không đủ để xóa. Nếu Audit đã lưu nhưng mất xác nhận, lần gửi lại cùng sự kiện cho phép hoàn tất luồng.
5. Với lỗi tạm thời hoặc thiếu xác nhận, tăng dần khoảng chờ đến 60 giây, thêm độ lệch ngẫu nhiên, cảnh báo sau 10 lần thất bại liên tiếp và tiếp tục thử. Với dữ liệu sai hoặc xung đột mã bị Audit từ chối vĩnh viễn, trả kết quả từ chối qua Kafka. Nguồn dừng tự gửi, giữ bản lỗi và cảnh báo vận hành. Sự kiện hợp lệ khác tiếp tục được xử lý.

## Kiểm chứng

### Luồng chính qua BFF và dashboard

Thực hiện thao tác qua HTTP của BFF với đúng quyền, đọc lại kết quả nghiệp vụ, sau đó tra cứu nhật ký bằng cùng API mà dashboard sử dụng. Trong thời hạn kiểm thử, truy vấn lại đến khi sự kiện xuất hiện. Đối chiếu số mục, tác nhân, đối tượng, thời điểm, nội dung thay đổi và mã xử lý. Kiểm tra hành vi quan sát được, tránh phụ thuộc vào số lần gọi hàm, thứ tự truy vấn hay cấu trúc nội bộ của worker.

- **Identity, Booking, Media và Payment.** Dùng lại cách khởi tạo BFF và gRPC trong các kiểm thử tạo đơn từ phiếu tư vấn, nội dung website, xác nhận ảnh và webhook thanh toán. Với thao tác chỉ có gRPC như tạo yêu cầu thanh toán, dùng giao diện nội bộ hiện có để tạo tình huống rồi đọc nhật ký qua BFF. Điều khiển đồng hồ để kiểm tra đơn hết hạn. Mô phỏng nhà cung cấp ảnh, thư và thanh toán theo các bộ kiểm thử hiện có.
- **Audit, BFF và dashboard.** Mở rộng kiểm thử quyền truy cập dashboard, bộ lọc ngày, phân trang và đọc dữ liệu nhật ký. Kiểm tra danh sách chứa cả dữ liệu cũ và mới, chi tiết trước và sau, số lượng, tìm kiếm và nhãn ở cả hai ngôn ngữ. Kiểm tra riêng khi thiếu quyền trang và khi thiếu quyền API.

### Khi cần quan sát trực tiếp việc giao nhận

- **Phục hồi và chống trùng.** Dùng lại kiểm thử Audit Outbox trên MongoDB, thử lại của Email Outbox và phục hồi Payment Outbox với PostgreSQL và Kafka thật. Tách dữ liệu, topic và nhóm nhận cho từng kịch bản. Mô phỏng mất xác nhận của broker và mất xác nhận của Audit riêng biệt. Tạm dừng Audit và nguồn phát sau khi broker đã nhận sự kiện. Dùng thời hạn lưu ngắn trong môi trường thử, đợi thông điệp hết hạn rồi khởi động lại cả hai bên. Kiểm tra sự kiện được gửi lại đúng mã, chỉ có một mục qua API và nguồn chỉ xóa mục chờ sau xác nhận hợp lệ.
- **Bảo vệ dữ liệu.** Dùng dữ liệu giả dễ nhận diện trong hồ sơ, nội dung thư, bản nháp, hành khách và giao dịch. Đối chiếu mục chờ, thông điệp nhật ký, bản ghi Audit và phản hồi API để phát hiện trường bị lộ ngay cả khi giao diện đã ẩn giá trị đó.

## Tiêu chí nghiệm thu

- [x] Xen kẽ 9 thao tác cũ với các nhóm mới, người có quyền đọc được cả danh sách và chi tiết ở VI và EN. Người thiếu quyền bị chặn ở trang hoặc API tương ứng.
- [x] Đăng ký tạo mục theo mã yêu cầu. Chỉ khi xác minh thành công mới thấy mục tạo tài khoản. Mời lần đầu tạo một mục tạo tài khoản. Gửi lại và chấp nhận tạo các mục riêng.
- [x] Đăng nhập rồi làm mới phiên và đăng xuất hai lần chỉ có một mục đăng nhập và một mục đăng xuất. Khôi phục mật khẩu chỉ có mục đổi mật khẩu khi thành công.
- [x] Nhân viên thay đổi người phụ trách trang được ghi đúng danh tính, khác người nhận phân công. Khách gửi phiếu qua luồng công khai không cần mã tài khoản. Khách hàng tự sửa hồ sơ có đúng loại tác nhân.
- [x] Đổi trạng thái 10 chuyến mà chỉ 7 chuyến thay đổi tạo 7 mục cùng mã xử lý. Tạo đơn từ phiếu đang mở ghi cả tạo đơn và đóng phiếu. Gửi lại cùng yêu cầu không sinh thêm mục.
- [x] Khi sửa đơn đã quá hạn khiến hệ thống lưu hủy đơn rồi trả lỗi, chỉ có mục tự hủy với tác nhân hệ thống. Tab lịch sử riêng vẫn hoạt động.
- [x] Sửa cài đặt website ghi đúng các trường thay đổi. Xóa mềm trang đã đăng VI và EN tạo một mục xóa, khôi phục tạo một mục riêng.
- [x] Bản nháp thay đổi hai lần tạo hai mục đúng phiên bản và ngôn ngữ. Loại trừ bản nháp vẫn thấy lần đăng. Lưu không đổi không tạo mục.
- [x] Cấp chữ ký chưa tạo mục ảnh. Cùng ảnh được xác nhận nhiều lần chỉ có một mục. Thư mời được thử lại rồi gửi thành công chỉ có một kết quả **Đã gửi**. Hết lượt thử chỉ ghi **Gửi thất bại** một lần.
- [x] Tạo yêu cầu thanh toán, để yêu cầu hết hạn rồi tạo yêu cầu thay thế cho cùng khoản cần thu. Tra được từng yêu cầu theo mã riêng và đúng trạng thái. Tác vụ hết hạn ghi tác nhân hệ thống.
- [x] Webhook và đồng bộ cùng phát hiện một giao dịch chỉ ghi nhận giao dịch một lần. Đối soát thủ công và các yêu cầu thanh toán đổi trạng thái liên quan có đúng tác nhân và mã xử lý.
- [x] Các sự kiện nhật ký mới không chứa dữ liệu bị loại trừ ở bất kỳ bước nào từ mục chờ, thông điệp Kafka đến bản ghi Audit và phản hồi API. Các sự kiện thanh toán phục vụ nghiệp vụ vẫn giữ contract cũ.
- [x] Ghi mục chờ thất bại thì thay đổi nghiệp vụ cũng bị hoàn tác. Tắt Kafka vẫn lưu được thay đổi cùng mục chờ, không chuyển qua gRPC và tự gửi khi bật lại.
- [x] Khi giao dịch hoàn tác, không có sự kiện. Khi Kafka mất kết nối hoặc Audit dừng lâu hơn thời hạn lưu thông điệp, các thay đổi đã lưu xuất hiện đúng một lần sau phục hồi, kể cả khi mất xác nhận hoặc khởi động lại.
- [x] Sự kiện cũ đang chờ được chuyển tiếp đúng mã. Lọc **Chưa phân loại** tìm được mục cũ thiếu loại tác nhân dù người thực hiện đã đổi vai trò. Không nhập lịch sử đơn trước thời điểm chuyển đổi.
- [x] Mất xác nhận 10 lần có cảnh báo và vẫn thử lại. Xác nhận sai mã không xóa mục chờ. Sự kiện cùng mã khác nội dung bị từ chối, giữ bản lỗi tại nguồn, không ghi đè bản gốc và không chặn sự kiện hợp lệ tiếp theo.
- [x] Kết hợp lọc theo ngày, hành động, phân hệ, loại tác nhân với tìm theo mã đối tượng hoặc mã xử lý cho kết quả, số lượng và thứ tự nhất quán qua các trang.

## Ngoài phạm vi

- Nhập lại lịch sử từng đơn, dựng lại các sự kiện chưa từng ghi hoặc suy đoán loại tác nhân cũ từ vai trò hiện tại.
- Ghi lượt xem, yêu cầu bị từ chối không phát sinh thay đổi, lần thử gửi thư trung gian, làm mới phiên và yêu cầu khôi phục mật khẩu.
- Thay đổi phân quyền, nghiệp vụ xác thực, cách gửi thư, luồng thanh toán hoặc tab Lịch sử riêng của đơn đặt tour.
- Xây màn hình quản lý Outbox, bổ sung nghiệp vụ cho AI Agent, tự đặt tour hoặc hoàn tiền.

## Ghi chú

ADR 0004 quy định cách nhận diện yêu cầu nghiệp vụ gửi lại. ADR 0006 và ADR 0008 quy định việc chuyển nhật ký và xác nhận đã lưu. Hai lần giao cùng một sự kiện vẫn có thể xảy ra dù yêu cầu nghiệp vụ chỉ được xử lý một lần.

Theo ADR 0003, Identity sở hữu kết quả gửi email tài khoản. Theo ADR 0007, giao dịch nhận tiền và yêu cầu thanh toán là hai đối tượng riêng. Một lần đối soát có thể thay đổi cả hai và tạo hai mục cùng mã xử lý.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi nghiệp vụ mở.
