# Thông báo trong ứng dụng

**Status:** ready-for-agent

## Mục tiêu và phạm vi

### Vấn đề

Khách hàng cần biết đơn đã được xác nhận chưa, còn khoản nào phải trả và giờ tập trung có thay đổi không. Nhân viên cần biết việc nào vừa được giao, việc nào sắp quá hạn và đồng nghiệp đã xử lý chưa. Chuông trên Dashboard hiện chỉ hiển thị trạng thái trống. Khách hàng chưa có nơi xem lại các thông báo trên website.

### Giải pháp

Mỗi tài khoản có một hộp thông báo cá nhân. Khi đang dùng website, người nhận thấy số chưa đọc thay đổi và có thể mở đúng đơn, chuyến hoặc công việc từ thông báo. Khi quay lại sau thời gian ngoại tuyến, họ xem được lịch sử. Kênh in-app hoạt động độc lập với email hiện có.

### Câu chuyện người dùng

1. Là khách hàng, tôi muốn biết thời hạn giữ chỗ để kịp thanh toán.
2. Là khách hàng, tôi muốn phân biệt đã nhận cọc, đã trả đủ và đã xác nhận đơn để biết mình còn phải làm gì.
3. Là khách hàng, tôi muốn nhận một kết quả cho mỗi lần xử lý yêu cầu hủy hoặc đổi chuyến để tránh hiểu nhầm có nhiều thay đổi trên đơn.
4. Là khách hàng, tôi muốn biết khoản tiền vừa hoàn và các đính chính để đối chiếu với tiền thực nhận.
5. Là người đặt tour, tôi muốn biết giờ hẹn, điểm tập trung mới hoặc chuyến bị hủy để điều chỉnh lịch đi.
6. Là chủ tài khoản, tôi muốn biết khi mật khẩu thay đổi hoặc tài khoản liên kết với Google để nhận ra thao tác bất thường.
7. Là nhân viên tư vấn, tôi muốn nhận yêu cầu mới, thông tin phân công và nhắc hẹn để liên hệ khách đúng ngày.
8. Là nhân viên hỗ trợ, tôi muốn biết khi được giao hỗ trợ một khách hàng để tiếp nhận công việc.
9. Là nhân viên xử lý đơn, tôi muốn mở ngay đơn mới hoặc yêu cầu của khách để kiểm tra và phản hồi.
10. Là nhân viên tài chính, tôi muốn phân biệt giao dịch cần đối soát với khoản cần hoàn để xử lý đúng nghiệp vụ.
11. Là nhân viên điều hành, tôi muốn được báo khi nhận chuyến, nhận việc hoặc sắp đến hạn để chuẩn bị kịp thời.
12. Là người xử lý hủy chuyến, tôi muốn biết khách đã chọn phương án nào để tiếp tục xử lý đúng đơn bị ảnh hưởng.
13. Là thành viên nhóm, tôi muốn biết việc đã được xử lý hoặc chuyển giao để tránh làm trùng.
14. Là người nhận, tôi muốn xem số chưa đọc và các mục mới nhất ngay trên thanh đầu trang để biết có việc cần chú ý mà không rời màn hình đang dùng.
15. Là người nhận, tôi muốn nhận biết mức độ quan trọng của từng mục để ưu tiên xử lý khi có nhiều thông báo cùng lúc.
16. Là người nhận, tôi muốn mở đúng chi tiết từ chuông hoặc thông báo nổi (toast) để tiếp tục công việc mà không phải tìm lại theo mã.
17. Là người nhận, tôi muốn lọc lịch sử theo trạng thái đọc, loại và khoảng ngày để tìm lại thông báo đã nhận.
18. Là người nhận, tôi muốn đánh dấu từng mục đã đọc hoặc chưa đọc để giữ lại những mục cần xem sau.
19. Là người nhận, tôi muốn đánh dấu tất cả đã đọc và xóa những mục đã đọc để dọn hộp thông báo của mình mà không ảnh hưởng đến đồng nghiệp.
20. Là người dùng nhiều thiết bị, tôi muốn số chưa đọc đồng bộ để biết mình đã xem những gì ở thiết bị khác.
21. Là người dùng mở nhiều tab, tôi muốn chỉ một tab hiện toast và phát âm thanh để tránh bị báo nhiều lần cho cùng một việc.
22. Là người dùng, tôi muốn chọn nhóm thông báo, toast và âm thanh để tập trung vào công việc mà vẫn nhận được cập nhật bắt buộc.
23. Là người dùng, tôi muốn đọc cả thông báo cũ bằng ngôn ngữ đang chọn để hiểu nội dung khi chuyển giữa tiếng Việt và tiếng Anh.
24. Là người dùng vừa kết nối lại, tôi muốn thấy các mục đã bỏ lỡ trong lịch sử để xem lại mà không nhận hàng loạt toast cũ.
25. Là nhân viên chuyển nhiệm vụ, tôi muốn hộp thông báo phản ánh quyền truy cập hiện tại để chỉ thấy nội dung mình còn được phép xem.
26. Là khách hàng, tôi muốn xem được kết quả giao dịch trên website ngay cả khi email gặp lỗi để biết đơn của mình đã được xử lý đến đâu.

## Hành vi mong muốn

### Thông báo cho khách hàng

Với [đơn đặt tour](customer-bookings.md), chỉ gửi cho tài khoản sở hữu đơn. Email liên hệ, số điện thoại và danh sách hành khách không xác lập quyền nhận. Đơn chưa liên kết tài khoản tiếp tục dùng các kênh liên hệ hiện có. Thông báo tài khoản chỉ gửi cho chính chủ tài khoản.

| Nghiệp vụ         | Khi nào gửi và nội dung chính                                                                                       | Nơi mở                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Đặt tour          | Giữ chỗ thành công kèm hạn giữ chỗ, xác nhận đơn kể cả đơn miễn phí, hủy đơn kèm lý do kể cả hết hạn giữ chỗ        | Chi tiết đơn                                    |
| Thanh toán        | Booking đã ghi nhận cọc hoặc trả đủ. Phân biệt số tiền đã ghi nhận với trạng thái xác nhận đơn                      | Chi tiết thanh toán của đơn                     |
| Nhắc thanh toán   | Đơn còn đủ điều kiện tại từng mốc nhắc bên dưới                                                                     | Đơn cần thanh toán                              |
| Hoàn tiền         | Từng lần [ghi nhận hoàn tiền](manual-booking-refunds.md) và đính chính khoản đã thông báo khi hủy phiếu sai         | Chi tiết đơn và khoản hoàn                      |
| Yêu cầu của khách | Chấp nhận, từ chối hoặc hết hạn yêu cầu hủy hay đổi chuyến. Khi đổi thành công, nêu chuyến mới và chênh lệch nếu có | Chi tiết đơn                                    |
| Khởi hành         | Nhắc giờ tập trung, thay đổi lịch trình, giờ hoặc điểm hẹn đã áp dụng cho chuyến, hủy chuyến kèm lựa chọn của khách | Thông tin chuyến hoặc phương án xử lý trong đơn |
| Tài khoản         | Đổi hoặc đặt lại mật khẩu thành công, [liên kết Google](google-account-linking.md) thành công                       | Tài khoản của người nhận                        |

Thông báo thay đổi chuyến lấy dữ liệu nghiệp vụ đã lưu. Việc gửi, sửa mẫu hoặc gửi lại email điều hành không tự tạo thêm thông báo in-app. Giữ nguyên lựa chọn gửi email của nhân viên.

### Thông báo cho nhân viên

| Nghiệp vụ         | Sự kiện                                                                                | Người nhận và đích mở                                                                      |
| ----------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Tư vấn            | Có yêu cầu mới, được phân công, đến ngày liên hệ lại                                   | Người phụ trách yêu cầu hoặc nhóm xử lý tư vấn, mở đúng yêu cầu                            |
| Hỗ trợ khách hàng | Được [phân công hỗ trợ](customer-support-assignment.md)                                | Nhân viên được giao, mở hồ sơ khách theo quyền                                             |
| Đơn đặt tour      | Có đơn mới, khách gửi yêu cầu hủy hoặc đổi chuyến                                      | Nhóm được xử lý thao tác tương ứng, mở đơn và yêu cầu nếu có                               |
| Đối soát          | Giao dịch nhận tiền cần đối soát, kể cả khi chưa xác định được đơn                     | Người phụ trách việc hoặc nhóm có quyền đối soát, mở giao dịch                             |
| Hoàn tiền         | Phát sinh khoản cần hoàn trên đơn                                                      | Người phụ trách việc hoặc nhóm có quyền xử lý hoàn, mở đơn cần hoàn                        |
| Điều hành chuyến  | Nhận phân công phụ trách chuyến hoặc công việc, việc sắp đến hạn, đến hạn hoặc quá hạn | Người phụ trách tương ứng, mở chuyến hoặc công việc                                        |
| Hủy chuyến        | Được giao xử lý đơn bị ảnh hưởng, khách phản hồi phương án                             | Người phụ trách trường hợp hủy hoặc nhóm đủ quyền, mở đúng đơn trong phần xử lý hủy chuyến |

Phân biệt **cần hoàn tiền** với **đã ghi nhận hoàn tiền**. Khi hoàn đủ hoặc đính chính phiếu, cập nhật công việc theo nghĩa vụ thực tế. Nếu nghĩa vụ phát sinh lại, áp dụng quy tắc của [công việc sau chuyến](departure-operations.md). Giao dịch thanh toán thành công thông thường không phát thông báo đại trà cho nhân viên.

### Phân phối và trạng thái công việc

- Ưu tiên người được giao đúng yêu cầu, trường hợp hủy, công việc hoặc chuyến và còn đủ quyền. Nếu chưa phân công hoặc người đó không còn đủ quyền, gửi cho nhóm có quyền xử lý nghiệp vụ tương ứng. Admin theo cùng quy tắc. Người hỗ trợ khách hàng không mặc nhiên phụ trách mọi đơn của khách.
- Loại người vừa thao tác khỏi danh sách nhận của nhân viên. Tự phân công không tạo thông báo cho chính mình. Khách vẫn nhận xác nhận giao dịch và thay đổi đơn do họ thực hiện.
- Mỗi người nhận có trạng thái đọc và xóa riêng. Việc một người đọc thông báo không làm thay đổi công việc hoặc số chưa đọc của người khác.
- Khi một người xử lý xong việc chung, cập nhật thông báo liên quan của mọi người nhận thành **Đã xử lý**, kèm người và thời điểm xử lý khi có. Giữ trong lịch sử, bỏ khỏi số chưa đọc và không tạo thông báo mới chỉ để báo hoàn tất.
- Khi bàn giao, thông báo giao việc cũ chuyển thành **Đã chuyển giao** và không còn tính vào số chưa đọc của người cũ. Người nhận mới được báo theo quy tắc phân công. Đọc, xóa hoặc chuyển giao không cấp thêm quyền.
- Gộp các thay đổi cùng một kết quả nghiệp vụ cho cùng người nhận. Trả đủ ngay và xác nhận đơn chỉ tạo một thông báo nêu cả hai kết quả. Duyệt hủy hoặc đổi chuyến chỉ gửi kết quả cuối. Hai lần trả tiền hoặc hoàn tiền độc lập vẫn có lịch sử riêng.

### Lịch nhắc

Tính theo giờ Việt Nam (`Asia/Ho_Chi_Minh`). Các mốc khởi hành và thanh toán tuân theo điều kiện của [đơn khách hàng](customer-bookings.md) và [điều hành chuyến](departure-operations.md).

| Mốc                         | Thời điểm gửi                                           | Điều kiện                                                                                     |
| --------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Sắp hết giữ chỗ             | Trước hạn 10 phút                                       | Đơn còn chờ thanh toán và chưa hết hạn                                                        |
| Gần ngày đi, còn thiếu tiền | 00:00 cách ngày đi 3 ngày (đi ngày 20 thì nhắc ngày 17) | Đơn còn số tiền phải trả                                                                      |
| Sắp đến hạn trả số dư       | Trước hạn 24 giờ                                        | Đơn đã xác nhận, còn số dư. Hạn là 23:59 ngày liền trước ngày đi                              |
| Nhắc khởi hành              | Trước giờ tập trung 24 giờ                              | Đơn đã xác nhận, chuyến đủ thông tin tập trung. Áp dụng quy tắc nhắc bù trước giờ hẹn hiện có |
| Liên hệ lại                 | 08:00 ngày hẹn                                          | Yêu cầu tư vấn chưa đóng                                                                      |
| Việc sắp đến hạn            | 08:00 ngày liền trước ngày đến hạn                      | Việc còn mở                                                                                   |
| Việc đến hạn                | 08:00 ngày đến hạn                                      | Việc còn mở                                                                                   |
| Việc quá hạn                | 08:00 ngày đầu tiên quá hạn                             | Việc còn mở, không lặp hằng ngày                                                              |

Mỗi mốc chỉ gửi một lần cho lần phát sinh tương ứng. Kiểm tra lại trạng thái, lịch và người nhận khi gửi bù hoặc thử lại. Bỏ mốc cũ khi đổi lịch, công việc hoàn tất hoặc điều kiện không còn đúng. Không nhắc thanh toán cho đơn đã hủy, đã trả đủ hoặc đang chờ xử lý yêu cầu hủy hay đổi chuyến. Không nhắc khởi hành sau giờ tập trung.

### Chuông, danh sách và thao tác

- Dùng chuông trên thanh công cụ Dashboard và bổ sung chuông cho khách đã đăng nhập trên website. Hai khu vực dùng chung hành vi, theo component và theme tương ứng. Giữ locale khi điều hướng.
- Badge đếm toàn bộ thông báo chưa đọc còn hiển thị cho tài khoản, ẩn khi bằng 0 và hiển thị `99+` khi vượt 99. Mở chuông không đánh dấu đã đọc.
- Popover có **Tất cả**, **Chưa đọc**, **Đánh dấu tất cả đã đọc** và **Xem tất cả thông báo**. Mỗi tab hiển thị tối đa 10 mục mới nhất phù hợp, nhóm theo ngày. Mỗi mục có icon theo nghiệp vụ, tiêu đề, nội dung ngắn, giờ gửi và chấm tròn nếu chưa đọc.
- **Xem tất cả thông báo** mở `/dashboard/notifications` cho nhân viên và `/account/notifications` cho khách. Lọc theo trạng thái đọc, loại và khoảng ngày. Lọc và sắp xếp mới nhất trước khi phân trang phía server.
- Trang nhân viên dùng bảng chung của Dashboard. Bấm tiêu đề để mở đối tượng liên quan. Nút **Hiển thị** cho phép ẩn hoặc hiện các cột Nội dung, Ngày nhận và Trạng thái đọc. Trong cột Trạng thái đọc, **Đã đọc** dùng màu xanh lá (`success`), **Chưa đọc** dùng màu đỏ (`error`). Menu thao tác nằm ở mép phải của từng dòng. Trang khách hàng giữ danh sách nhóm theo ngày.
- Màu của biểu tượng nghiệp vụ và nền tròn thể hiện mức ưu tiên. **Thông thường** dùng xanh dương (`info`) cho đơn mới, thanh toán thành công. **Cần chú ý** dùng vàng cam (`warning`) cho việc sắp đến hạn, giao dịch cần đối soát. **Quan trọng** dùng đỏ (`error`) cho hủy chuyến, việc quá hạn. Tên mức chỉ hiện khi trỏ vào biểu tượng và được cung cấp cho trình đọc màn hình. Chấm xanh lá thể hiện trạng thái chưa đọc. Mức ưu tiên không thay đổi thứ tự thời gian.
- Bấm một mục hoặc liên kết trên toast để đánh dấu đã đọc và mở đúng đối tượng. Cho phép đánh dấu đã đọc hoặc chưa đọc từng mục. **Đánh dấu tất cả đã đọc** áp dụng cho toàn bộ hộp thông báo hiện có của người dùng, kể cả các trang chưa tải.
- Cho phép xóa từng mục hoặc **Xóa tất cả đã đọc** sau khi xác nhận thao tác hàng loạt. Giữ nguyên mục chưa đọc khi xóa hàng loạt. Xóa chỉ ảnh hưởng đến hộp thông báo của người thao tác.
- Phân biệt đang tải, chưa có thông báo, bộ lọc không có kết quả và lỗi tải. Khi lỗi, hiển thị thông báo theo locale và cho thử lại. Nếu ghi thất bại, khôi phục trạng thái đã lưu và số chưa đọc tương ứng.

### Cài đặt cá nhân

Người dùng bật hoặc tắt toast, âm thanh và các nhóm được phép tùy chỉnh. Âm thanh mặc định tắt. Thay đổi cài đặt nhận áp dụng cho thông báo mới, giữ nguyên lịch sử và trạng thái đọc.

| Quy tắc                              | Nhóm thông báo                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Luôn lưu cho người nhận đủ điều kiện | Bảo mật tài khoản, thanh toán, hoàn tiền, hủy đơn, hủy chuyến, thay đổi giờ hoặc điểm tập trung, công việc được giao trực tiếp |
| Có thể tắt nhận                      | Yêu cầu tư vấn mới, đơn mới, nhắc việc thông thường                                                                            |

Nếu một thông báo thỏa cả hai nhóm, ưu tiên quy tắc luôn lưu. Ví dụ, tắt tư vấn mới vẫn nhận việc tư vấn được giao trực tiếp. Có thể tắt toast và âm thanh ngay cả với thông báo bắt buộc. Các tùy chọn này chỉ điều khiển kênh in-app.

### Realtime và đồng bộ

- Khi có thông báo mới, cập nhật badge và danh sách. Nếu bật toast, hiển thị trong 5 giây với nút đóng và liên kết xem chi tiết. Hạn chế toast nối tiếp khi nhiều mục đến cùng lúc, vẫn lưu đủ các mục hợp lệ.
- Đồng bộ các thay đổi nhận, đọc, xóa, chuyển giao và xử lý giữa các tab và thiết bị của cùng tài khoản. Trong cùng trình duyệt, chỉ một tab đang hoạt động hiển thị toast và phát âm thanh. Thay đổi trạng thái không phát lại âm báo.
- Khi tải trang, mở lại website hoặc khôi phục kết nối, đọc lại dữ liệu đã lưu, không phát toast hay âm thanh cho lịch sử. Khi SSE gián đoạn, tự kết nối lại và tạm kiểm tra mỗi 30 giây. Dừng kiểm tra định kỳ khi kết nối phục hồi.
- Khi đăng xuất hoặc đổi tài khoản, đóng kết nối cũ, dừng kiểm tra định kỳ và xóa cache liên quan trước khi hiển thị hộp thông báo mới.

## Quyết định triển khai

### Quyền và contract liên quan

- BFF xác định tài khoản từ phiên đã xác thực cho cả HTTP và SSE. Người dùng chỉ được đọc và cập nhật hộp thông báo, số chưa đọc và cài đặt của chính mình. Không nhận mã người dùng do trình duyệt chỉ định để truy cập hộp thư khác.
- Áp dụng [quyền Dashboard](dashboard-permissions.md) và quyền API của đối tượng đích. Khi chọn nhóm nhận, yêu cầu quyền xử lý tương ứng. Ví dụ, người chỉ xem giao dịch không thuộc nhóm nhận yêu cầu đối soát. Phân công không cấp quyền.
- Khi mất quyền xem, loại thông báo liên quan khỏi phản hồi API, danh sách, kết quả lọc và số chưa đọc. Giữ bản ghi tới hạn lưu. Kiểm tra quyền hiện tại khi mở liên kết cũ. Với khách, kiểm tra quyền sở hữu đơn. Không để nội dung nội bộ, ghi chú xử lý hoặc chứng từ xuất hiện trong thông báo của khách.

### Từ nghiệp vụ đến Notification

| Bên chịu trách nhiệm | Contract và kết quả                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Booking              | Phát yêu cầu cho tư vấn, đặt tour, kết quả thu và hoàn đã áp dụng vào đơn, nhắc hạn và điều hành chuyến. Chỉ xác nhận đơn theo kết quả của Booking                  |
| Payment              | Phát yêu cầu cho nghiệp vụ đối soát. Giữ cách [phân biệt giao dịch và yêu cầu thanh toán](../adr/0007-payment-reconciliation.md)                                    |
| Identity             | Phát yêu cầu đối với thay đổi tài khoản và phân công hỗ trợ khách hàng. Cung cấp thông tin tài khoản và quyền cần thiết để xác định người nhận                      |
| Notification         | Mở rộng service hiện có để nhận lệnh Kafka, xác định người nhận, áp dụng cài đặt, lưu và cập nhật thông báo. Giữ gRPC gửi email hiện có                             |
| BFF và frontend      | Next chuyển HTTP của trình duyệt tới BFF. BFF gọi Notification qua gRPC cho các thao tác hộp thông báo và mở SSE theo phiên. Frontend dùng React Query và next-intl |

Service sở hữu nghiệp vụ ghi thay đổi và yêu cầu gửi vào Outbox trong cùng giao dịch. Sau khi giao dịch thành công, chuyển lệnh qua topic `notification.command.create-in-app.v1` tới nhóm consumer của Notification theo [ADR 0006](../adr/0006-kafka-messaging.md) và [ADR 0010](../adr/0010-nestjs-kafka-transport.md). Đăng ký topic, DLT và replay trong Kafka Init. Email và in-app có kết quả gửi độc lập.

Lệnh mang định danh thông điệp ổn định, nguồn, thời điểm phát sinh, loại thông báo, định danh đối tượng và lần phát sinh nghiệp vụ, người thao tác nếu có, căn cứ xác định người nhận, dữ liệu hiển thị và đích điều hướng. Dùng định danh đối tượng nghiệp vụ làm partition key. Khi xử lý xong hoặc chuyển giao, cần liên kết được với đúng lần giao việc để cập nhật thông báo cũ.

Notification chống trùng theo người nhận, loại thông báo và lần phát sinh nghiệp vụ. Ghi kết quả xử lý và thông báo nhất quán. Phát lại lệnh cũ không tạo thêm bản ghi, khôi phục mục đã xóa, đặt lại trạng thái đọc hay đưa việc đã xong về trạng thái chờ. Phân biệt việc gửi lại cùng một lệnh với lần phát sinh hợp lệ tiếp theo.

### Lưu trữ và nội dung

Notification dùng PostgreSQL riêng và TypeORM. Ba bảng dự kiến phục vụ các mục đích sau.

| Bảng                       | Dữ liệu                                                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `notifications`            | Nội dung dùng chung, loại, mức ưu tiên, dữ liệu động, đối tượng nghiệp vụ, kết quả xử lý, thời điểm phát sinh và dữ liệu điều hướng |
| `notification_recipients`  | Liên kết người nhận, thời điểm đọc, trạng thái xóa và thông tin chuyển giao riêng cho người nhận                                    |
| `notification_preferences` | Tùy chọn toast, âm thanh và nhóm thông báo theo tài khoản                                                                           |

Lưu mã loại và dữ liệu động để dựng tiêu đề, nội dung, số tiền và thời gian theo locale hiện tại. Khi chuyển giữa `vi` và `en`, cả lịch sử đổi ngôn ngữ mà không tạo bản sao. Chỉ dùng chung nội dung khi mọi người nhận được phép thấy cùng dữ liệu.

Lưu mặc định 180 ngày, cấu hình qua `NOTIFICATION_RETENTION_DAYS`. Tác vụ nền dọn thông báo và liên kết người nhận hết hạn. Giữ khóa chống trùng phù hợp với thời gian có thể phát lại. Chỉ tạo thông báo cho lần phát sinh từ thời điểm bật tính năng, kể cả khi consumer đọc được lịch sử Kafka cũ.

### Đọc, ghi và phát tín hiệu

| Thao tác qua HTTP và gRPC                                       | Kết quả quan sát được                                                                                                         |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Đọc danh sách và số chưa đọc                                    | Trả các mục đúng quyền, bộ lọc, thứ tự, phân trang và tổng chưa đọc của tài khoản. Dùng cùng nguồn cho chuông và trang đầy đủ |
| Đánh dấu một mục hoặc tất cả đã đọc, chuyển một mục về chưa đọc | Cập nhật trạng thái cá nhân và số chưa đọc. Gửi lại cùng thao tác cho cùng mục giữ nguyên kết quả                             |
| Xóa một mục hoặc tất cả đã đọc                                  | Chỉ ẩn các mục phù hợp của người thao tác. Thao tác hàng loạt không cần tải từng trang                                        |
| Đọc và lưu cài đặt                                              | Trả lại lựa chọn đã lưu, bảo toàn các nhóm bắt buộc ngay cả khi gọi API trực tiếp                                             |

Sau khi lưu thành công, Notification phát tín hiệu thay đổi qua Redis Pub/Sub. BFF chuyển tín hiệu qua SSE cho đúng tài khoản trong thời hạn phiên. Frontend đọc lại dữ liệu được phép xem, phân biệt thông báo mới với cập nhật trạng thái. Redis gián đoạn không làm mất dữ liệu đã lưu.

Nếu Kafka gián đoạn, Outbox giữ lệnh để thử lại. Nếu Notification tạm dừng, consumer tiếp tục khi phục hồi. Lệnh xử lý lỗi hết số lần thử đi vào DLT để điều tra và phát lại theo [cơ chế phục hồi](retry-and-outbox.md). Dùng định danh thông điệp và nghiệp vụ để đối chiếu log. Lỗi phân phối không đảo kết quả nghiệp vụ đã lưu.

## Kiểm chứng

Đánh giá kết quả quan sát được từ bên ngoài. Một ca kiểm thử cần cho biết ai nhận được thông báo, họ thấy bao nhiêu mục, có thể mở nội dung nào và trạng thái thay đổi ra sao sau thao tác hoặc khi kết nối lại.

| Điểm kiểm tra       | Cách kiểm tra và luồng tham chiếu                                                                                                                                                                                                                                                                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP và SSE của BFF | Dùng các luồng hiện có về tạo đơn, nhắc thanh toán, hoàn tiền và phân công để kích hoạt nghiệp vụ ở Booking, Payment hoặc Identity. Theo cách kiểm tra cập nhật thanh toán của khách, mở SSE trước khi thao tác, chờ tín hiệu rồi đọc lại dữ liệu qua HTTP. Đối chiếu hộp thông báo của người nhận với phiên không đủ quyền. |
| Trình duyệt         | Kiểm tra chuông, danh sách và cài đặt trên Dashboard và website khách. Dùng hai tab cùng trình duyệt và một phiên khác của cùng tài khoản để kiểm tra đồng bộ, toast, âm thanh và khôi phục kết nối.                                                                                                                         |

Điều khiển thời gian để kiểm tra trước và sau mỗi mốc nhắc. Khi mô phỏng gián đoạn Kafka, Notification hoặc Redis Pub/Sub, đối chiếu cả kết quả nghiệp vụ ban đầu và hộp thông báo sau phục hồi.

## Tiêu chí nghiệm thu

### Luồng nghiệp vụ qua HTTP và SSE của BFF

- [ ] Với mỗi dòng trong hai bảng sự kiện, khi nghiệp vụ thành công, đúng người nhận thấy đúng nội dung, thời gian và liên kết. Thao tác bị từ chối hoặc giao dịch bị hủy trước khi lưu không sinh thông báo thành công.
- [ ] Đơn có email liên hệ khác email chủ tài khoản chỉ hiện trong hộp của chủ đơn. Tài khoản trùng email hoặc số điện thoại với đơn chưa liên kết không nhận được nội dung đơn.
- [ ] Khi khách trả đủ ngay và Booking xác nhận đơn, khách nhận đúng một mục nêu cả hai kết quả. Nếu giao dịch cần đối soát, nhân viên đủ quyền nhận việc và khách chưa thấy xác nhận sai. Cấp lại QR không tạo thêm xác nhận thanh toán.
- [ ] Thu cọc rồi thu đủ tạo hai kết quả riêng. Hai lần hoàn hợp lệ cũng có hai mục riêng. Hủy phiếu đã thông báo tạo đúng một đính chính. Phát lại sự kiện lịch sử không tạo yêu cầu hoàn mới.
- [ ] Duyệt yêu cầu hủy hoặc đổi chuyến chỉ báo kết quả cuối một lần. Từ chối và hết hạn hiển thị đúng kết quả. Hủy chuyến hiển thị phương án của đúng đơn, nhân viên phụ trách nhận phản hồi của khách.
- [ ] Khi đổi giờ hoặc điểm hẹn, khách bị ảnh hưởng xem được thông tin mới. Gửi lại email không tạo bản sao. Email thất bại vẫn có thông báo in-app, kênh in-app lỗi không chặn luồng email.
- [ ] Đặt lại mật khẩu hoặc liên kết Google thành công chỉ báo cho chủ tài khoản. Đăng nhập lại bằng tài khoản đã liên kết không tạo thêm thông báo liên kết.
- [ ] Yêu cầu tư vấn đã giao chỉ báo người phụ trách đủ quyền. Khi chưa giao hoặc người đó mất quyền, nhóm đủ quyền nhận việc. Người chỉ có quyền xem, Admin thiếu quyền xử lý và người vừa thực hiện thao tác không nhận thay.
- [ ] Khi quản lý giao khách hàng cho nhân viên hỗ trợ, người được giao nhận một mục mở đúng hồ sơ nếu đủ quyền. Nhân viên tự phân công không nhận thông báo cho chính thao tác đó.
- [ ] Khi một khách tự tạo đơn, khách vẫn nhận xác nhận giữ chỗ hoặc xác nhận đơn. Nhân viên đủ quyền và đang bật nhóm đơn mới nhận thông báo mở đúng đơn đó.
- [ ] Khi năm nhân viên nhận cùng một giao dịch, một người đọc chỉ làm giảm số chưa đọc của người đó. Khi đối soát xong, cả năm thấy **Đã xử lý**, không còn nhắc việc chưa đọc và không nhận thêm mục báo hoàn tất.
- [ ] Khi đổi người phụ trách từ A sang B, A thấy **Đã chuyển giao** nếu còn quyền, B nhận việc đúng một lần. Phát lại lần phân công cũ không chuyển việc về A.
- [ ] Tại từng mốc trong bảng lịch nhắc, người nhận đủ điều kiện nhận đúng một lần. Chạy lại cùng mốc, đổi hạn, đóng yêu cầu, trả đủ, hoàn tất việc hoặc hủy đơn không phát nhắc cũ. Việc quá hạn nhiều ngày chỉ báo quá hạn một lần.
- [ ] Tài khoản khác không thể đọc, sửa, xóa hoặc nhận SSE của người nhận. Khi mất quyền, mục bị hạn chế biến mất khỏi danh sách và số chưa đọc, mở liên kết cũ không truy cập được dữ liệu đích.
- [ ] Khi tắt nhóm được phép tùy chỉnh, thông báo mới thuộc nhóm đó không xuất hiện. Cài đặt không làm mất lịch sử hoặc chặn thông báo bắt buộc, kể cả khi gọi thẳng API.
- [ ] Nhân viên tắt thông báo tư vấn mới không nhận thông báo chung khi có yêu cầu mới. Nếu sau đó được giao trực tiếp yêu cầu này, nhân viên vẫn nhận thông báo phân công.
- [ ] Khi Kafka hoặc Notification tạm ngừng, sau khi phục hồi mỗi kết quả hợp lệ xuất hiện đúng một lần. Lệnh lỗi đi vào DLT có thể phát lại sau khi xử lý nguyên nhân. Gửi lại lệnh sau khi đọc hoặc xóa không làm mục quay lại trạng thái chưa đọc.
- [ ] Khi bật tính năng, không phát lại lịch sử trước thời điểm bật. Tác vụ dọn hết hạn tuân theo mặc định 180 ngày và giá trị cấu hình thay thế, giữ nguyên cài đặt cá nhân.

### Trên trình duyệt

- [ ] Chuông ẩn badge khi hết mục chưa đọc, hiện `99+` khi có 100 mục chưa đọc. Mở chuông vẫn giữ số đếm. Hai tab hiển thị tối đa 10 mục phù hợp, mới nhất trước, nhóm theo ngày và phân biệt cả ba mức ưu tiên.
- [ ] **Xem tất cả thông báo** tới đúng trang theo khu vực và locale. Lọc kết hợp và chuyển trang cho kết quả nhất quán. Chuyển ngôn ngữ đổi cả nội dung cũ. Trạng thái trống phân biệt được với lỗi tải và có thể thử lại khi lỗi.
- [ ] Bấm mục hoặc toast mở đúng chi tiết và đánh dấu đã đọc. Đánh dấu chưa đọc và đánh dấu tất cả đã đọc đồng bộ trên các tab, thiết bị và những trang chưa mở.
- [ ] Xóa một mục không ảnh hưởng người nhận khác. Hủy xác nhận xóa hàng loạt giữ nguyên danh sách. Xác nhận chỉ xóa mục đã đọc. Lỗi ghi không làm sai số đếm hoặc trạng thái khi tải lại.
- [ ] Khi có mục mới, badge tự cập nhật. Nếu bật toast, chỉ một tab đang hoạt động hiển thị trong 5 giây, có thể đóng sớm. Âm thanh mặc định tắt, khi bật chỉ phát một lần trong cùng trình duyệt. Nhiều mục đến cùng lúc không làm mất lịch sử.
- [ ] Sau khi tắt toast và âm thanh rồi tải lại trang, người dùng vẫn thấy lựa chọn đã lưu. Khi có thông báo hủy chuyến, chuông và danh sách cập nhật mà không hiện toast hay phát âm thanh.
- [ ] Khi SSE hoặc Redis Pub/Sub gián đoạn, thông báo đã lưu vẫn đọc được và giao diện kiểm tra mỗi 30 giây. Kết nối lại khôi phục cập nhật trực tiếp, dừng polling và không phát lại toast hoặc âm thanh cũ.
- [ ] Đóng website rồi mở lại vẫn thấy các mục đã nhận trong thời gian ngoại tuyến. Sau đăng xuất và đăng nhập bằng tài khoản khác, không còn badge, nội dung hoặc tín hiệu của tài khoản trước.

## Ngoài phạm vi

- Soạn và gửi thủ công thông báo in-app, Web Push khi website đã đóng và màn hình riêng để Admin tra cứu lịch sử phân phối.
- Tạo thông báo hồi tố từ lịch sử trước khi bật tính năng hoặc thay đổi cách gửi email hiện tại.

## Ghi chú

Thời hạn 180 ngày áp dụng cho lịch sử thông báo. Xóa thông báo hoặc dọn lịch sử không xóa đơn, giao dịch, phiếu hoàn hay công việc liên quan. Khi người nhận mở một mục còn trong lịch sử, màn hình đích hiển thị trạng thái nghiệp vụ hiện tại theo quyền của họ.

### Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi nghiệp vụ chờ xác nhận trong phạm vi đã thống nhất.
