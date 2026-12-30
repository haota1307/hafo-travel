# Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga

**Status:** resolved

## Mục tiêu và phạm vi

### Vấn đề

Khách có thể đóng trình duyệt ngay sau khi đặt tour, trước khi trang gửi yêu cầu tạo QR. Nhân viên có thể gặp lỗi kết nối sau khi Payment đã lưu phiếu hoàn tiền. Trong cả hai trường hợp, người dùng cần biết thao tác nào đã thành công và có thể tiếp tục từ đâu mà không tạo thêm đơn hoặc ghi tiền hai lần.

Khi hủy một chuyến, một đơn gặp lỗi đồng bộ có thể cần xử lý riêng trong khi các khách khác vẫn cần nhận thông báo. Người điều hành cần phân biệt công việc kỹ thuật đang bị gián đoạn với việc chờ khách chọn chuyến thay thế hoặc nhận lại tiền.

### Giải pháp

Booking lưu tiến độ của năm quy trình theo [ADR 0013](../adr/0013-booking-sagas.md). Khách có thể quay lại đơn và tiếp tục thanh toán. Nhân viên thấy kết quả đã ghi nhận, khoản còn phải thu hoặc phải hoàn và việc đang chờ xử lý. Quản trị viên có thể kiểm tra bước gặp sự cố và can thiệp trong phạm vi được cấp quyền. Hệ thống tiếp tục xử lý sau gián đoạn, giữ nguyên thời hạn, chính sách tài chính và quyền lợi của khách.

### Câu chuyện người dùng

1. Là người đặt tour, tôi muốn chọn đặt cọc hoặc trả toàn bộ khi gửi đơn để hệ thống chuẩn bị đúng khoản cần thu.
2. Là người đặt tour, tôi muốn nhận mã đơn và hạn giữ chỗ ngay khi giữ chỗ thành công để tra cứu được đơn dù chưa có QR.
3. Là người đặt tour, tôi muốn mở lại đơn sau khi đóng trình duyệt để tiếp tục thanh toán mà không phải đặt lại.
4. Là người đặt tour, tôi muốn thử lại khi tạo thanh toán bị gián đoạn để lấy được QR trong thời gian còn giữ chỗ.
5. Là người đặt tour, tôi muốn phân biệt hạn QR với hạn giữ chỗ để biết khi nào có thể cấp lại mã.
6. Là người đặt tour, tôi muốn thấy đơn được xác nhận khi đã cọc đủ theo yêu cầu để biết mình còn phải trả bao nhiêu.
7. Là người đặt tour, tôi muốn đơn miễn phí được xác nhận ngay khi còn chỗ để không phải qua màn hình chuyển khoản.
8. Là nhân viên đặt tour, tôi muốn tiếp tục xác nhận thủ công theo quyền hiện có để giải quyết đơn mà không ghi nhận khoản thu giả.
9. Là nhân viên điều hành, tôi muốn chỗ hết hạn được trả lại đúng lúc để nhận đơn khác dù dịch vụ thanh toán đang gián đoạn.
10. Là khách đã chuyển tiền, tôi muốn biết khi giao dịch cần kiểm tra để tránh chuyển thêm một lần.
11. Là nhân viên đối soát, tôi muốn xem khoản tiền thực nhận dù đơn đã hủy để có căn cứ xử lý với khách.
12. Là nhân viên đối soát, tôi muốn phân biệt tiền đến muộn với thông báo đến muộn để kiểm tra đúng thời điểm ngân hàng ghi nhận.
13. Là nhân viên thu tiền, tôi muốn một khoản cần thu chỉ được ghi nhận một lần kể cả khi khách dùng hai QR để tránh tính trùng.
14. Là người điều hành, tôi muốn kiểm tra lại danh sách đơn bị ảnh hưởng trước khi hủy chuyến để tránh bỏ sót thay đổi vừa phát sinh.
15. Là người điều hành, tôi muốn từng đơn được xử lý độc lập để sự cố trên một đơn không làm chậm cả đoàn.
16. Là người điều hành, tôi muốn biết đơn nào còn lỗi đồng bộ để xử lý đúng đơn thay vì hủy chuyến lại.
17. Là khách đã trả tiền trên chuyến bị hủy, tôi muốn được chọn đổi chuyến hoặc nhận lại tiền để giữ quyền lợi của mình.
18. Là nhân viên chăm sóc khách hàng, tôi muốn theo dõi các lựa chọn chưa giải quyết sau khi hệ thống đã hủy chuyến xong để tiếp tục liên hệ khách.
19. Là người đặt tour, tôi muốn giữ mã đơn và lịch sử thu tiền khi đổi chuyến để dễ đối chiếu khoản chênh lệch.
20. Là nhân viên đổi chuyến, tôi muốn giữ nguyên chỗ cũ nếu chuyến mới vừa hết chỗ để khách không mất cả hai lựa chọn.
21. Là nhân viên đổi chuyến, tôi muốn chỗ mới đã được xác nhận vẫn còn khi Payment tạm ngừng hoạt động để không phải chuyển khách về chuyến cũ.
22. Là nhân viên thu tiền, tôi muốn tạm dừng tạo yêu cầu thu khi giá mới chưa đồng bộ để tránh yêu cầu khách trả sai số tiền.
23. Là nhân viên tài chính, tôi muốn ghi nhận khoản đã thực trả bên ngoài hệ thống để số tiền còn giữ trên đơn phản ánh đúng thực tế.
24. Là nhân viên tài chính, tôi muốn tìm lại phiếu đã lập khi mất phản hồi để không ghi thêm một khoản hoàn.
25. Là nhân viên tài chính, tôi muốn bổ sung chứng từ sau khi dịch vụ lưu tệp phục hồi để phiếu hợp lệ vẫn được ghi nhận ngay.
26. Là người quản lý, tôi muốn hai lần lập phiếu đồng thời vẫn tuân thủ hạn mức hoàn tiền để tránh hoàn vượt số tiền còn giữ.
27. Là quản trị viên, tôi muốn thấy các lần chạy cần can thiệp trước để ưu tiên sự cố đang ảnh hưởng tới khách.
28. Là quản trị viên, tôi muốn tìm theo mã đơn, chuyến, thanh toán hoặc Saga để tra cứu từ thông tin người báo lỗi có sẵn.
29. Là quản trị viên, tôi muốn xem từng bước, số lần thử và lỗi để phân biệt chờ thanh toán với chờ xử lý sự cố.
30. Là quản trị viên, tôi muốn mở từng đơn từ tiến độ hủy chuyến để xác định đơn nào còn cản trở việc đồng bộ.
31. Là người có quyền xử lý, tôi muốn nhận thông báo ngay khi cần can thiệp để mở đúng lần chạy từ chuông thông báo.
32. Là người có quyền thử lại, tôi muốn chạy lại đúng bước an toàn đã lỗi để bảo toàn các bước đã thành công.
33. Là người có quyền xác minh, tôi muốn tra cứu kết quả thực tế trước khi xác nhận để không đảo ngược nhầm một giao dịch.
34. Là người xử lý sự cố, tôi muốn biết nếu người khác đã xử lý trước để không áp dụng quyết định trên dữ liệu cũ.
35. Là người kiểm tra nội bộ, tôi muốn tra được người thao tác, thời điểm, lý do và kết quả để kiểm tra việc can thiệp.
36. Là nhân viên nghiệp vụ, tôi muốn thấy cảnh báo ngay tại đơn, chuyến, thanh toán hoặc phiếu hoàn liên quan để biết lúc nào cần hỗ trợ.
37. Là khách hàng, tôi muốn nhận hướng dẫn bằng ngôn ngữ nghiệp vụ để biết nên chờ, thử lại hay liên hệ hỗ trợ.
38. Là người vận hành, tôi muốn hệ thống tiếp tục đúng bước sau khi khởi động lại để không kéo dài thời hạn hoặc xử lý trùng.
39. Là người vận hành, tôi muốn giới hạn số đơn được xử lý đồng thời khi hủy chuyến đông khách để các yêu cầu khác vẫn được phục vụ.
40. Là quản trị viên, tôi muốn lịch sử đã kết thúc được dọn theo thời hạn nhưng sự cố còn mở vẫn tra cứu được để tiếp tục xử lý.

## Hành vi mong muốn

### 1. Đặt tour, giữ chỗ và thanh toán

- Áp dụng [quy tắc đặt tour của khách](customer-bookings.md) và [đơn do nhân viên tạo](dashboard-bookings.md). Khách gửi lựa chọn thanh toán cùng yêu cầu đặt tour. Sau khi giữ chỗ thành công, trả mã đơn, trạng thái và hạn giữ chỗ. Booking tự tiếp tục tạo yêu cầu thanh toán kể cả khi khách đóng trang. Đơn 0 đồng đủ điều kiện được xác nhận ngay và bỏ qua thanh toán.
- Đơn online giữ chỗ 30 phút, tối đa đến 23:59 ngày trước ngày khởi hành theo giờ Việt Nam. Đơn nhân viên tạo giữ quy tắc hiện có, mặc định 24 giờ. Tôn trọng số tiền và hạn thanh toán nhân viên đã thỏa thuận. Khách tự đặt có thể cọc 30% hoặc trả toàn bộ.
- Nếu Payment tạm ngừng hoạt động, hiển thị **Đang tạo thanh toán**, mã đơn và hạn giữ chỗ. Khách có thể thử lại. Thao tác của khách và lần thử tự động cho cùng yêu cầu phải dẫn về cùng kết quả. Mở lại đơn hiển thị QR còn hiệu lực. QR khách tự tạo có hạn 15 phút, tối đa đến hạn giữ chỗ nếu đơn còn chờ.
- Khi QR hết hạn mà khoản cần thu vẫn mở và đơn còn hiệu lực, cho cấp QR mới cho cùng khoản. Giữ nguyên hạn giữ chỗ. Đổi từ cọc sang trả toàn bộ theo điều kiện hiện có là thay đổi khoản cần thu, khác với cấp lại QR.
- Khi đã ghi nhận đủ cọc hoặc toàn bộ khoản cần thu và đơn được xác nhận, kết thúc quy trình. Nhân viên xác nhận thủ công hợp lệ cũng kết thúc việc giữ chỗ mà không tạo khoản thu. Các lần thu thêm trên đơn đã xác nhận được xử lý riêng.
- Khi hết hạn, kiểm tra lại trạng thái đơn. Chỉ hủy và trả chỗ nếu đơn vẫn chờ thanh toán. Đồng bộ việc đóng yêu cầu thu còn mở với Payment. Đơn đã xác nhận còn nợ không bị hủy khi hết hạn. Nếu đơn đã hủy vì lý do khác, dừng tạo QR và tránh trả chỗ lần thứ hai.

### 2. Tiếp nhận chuyển khoản và xử lý tiền đến muộn

- Payment đối chiếu giao dịch theo [quy tắc thanh toán trực tuyến](online-payment.md). Dùng thời điểm ngân hàng ghi nhận để xét hạn thanh toán. Booking kiểm tra lại hiệu lực đơn, chuyến, hạn giữ chỗ và yêu cầu của khách khi áp dụng kết quả.
- Đơn còn đủ điều kiện nhận tiền được ghi nhận đúng một lần. Khi cần xác nhận đơn, kết quả này kết thúc bước chờ của quy trình đặt tour. Một sự kiện đến lại không được tạo thêm khoản thu hoặc trả chỗ.
- Khoản chuyển sau hạn, sau khi hủy, sai số tiền hoặc chuyển thêm cho khoản đã thu được giữ để đối soát. Nếu ngân hàng ghi nhận đúng hạn nhưng Booking đã hủy đơn và trả chỗ trước khi nhận kết quả, vẫn giữ nguyên việc hủy. Nếu Payment đã ghép tiền mà Booking từ chối, Payment gỡ liên kết tương ứng, giữ giao dịch thực nhận và chuyển sang **Cần đối soát**.
- Hoàn tất việc xử lý ngoại lệ khi hai bên đã đồng bộ và yêu cầu thông báo cho nhân viên đã được lưu. Đối soát của nhân viên tiếp tục riêng. Không tự khôi phục đơn, thu thêm hoặc tự hoàn tiền. Khi xác định được đơn liên quan, khách thấy **Giao dịch cần kiểm tra** và hướng dẫn liên hệ hỗ trợ.

### 3. Hủy chuyến và xử lý từng đơn

- Giữ bước xem trước và kiểm tra lại điều kiện theo [quy trình điều hành chuyến](departure-operations.md). Nếu danh sách ảnh hưởng thay đổi, yêu cầu xem lại. Khi xác nhận hợp lệ, đóng bán vĩnh viễn, đánh dấu chuyến đã hủy và ghi nhận các đơn bị ảnh hưởng của lần hủy này.
- Saga cha theo dõi các Saga con theo từng đơn. Hủy đơn giữ chỗ chưa thu tiền, trả chỗ và xử lý yêu cầu đang mở theo quy tắc hủy chuyến hiện có. Với đơn đã xác nhận hoặc đã trả tiền, bảo toàn quyền lựa chọn đổi chuyến hoặc hủy đơn để nhận lại tiền. Đồng bộ yêu cầu thu, ghi nhận công việc và lưu thông báo tương ứng.
- Đơn gặp lỗi được thử lại hoặc chuyển cho người xử lý riêng. Tiếp tục xử lý các đơn khác và giữ nguyên trạng thái chuyến. Khi phục hồi, chỉ tiếp tục phần việc còn thiếu của đúng lần hủy.
- Saga cha kết thúc khi tất cả các đơn đã hoàn tất phần xử lý hệ thống nêu trên. Tiến độ giải quyết quyền lợi khách vẫn có thể còn mở. Lựa chọn sau đó của khách dẫn tới quy trình đổi chuyến hoặc hoàn tiền riêng. Chỉ báo **Đã xử lý xong** theo điều kiện nghiệp vụ khi mọi đơn đã giải quyết và không còn khoản chờ hoàn hoặc giao dịch cần đối soát.

### 4. Đổi chuyến và chênh lệch giá

- Phân biệt đề nghị của khách với thời điểm chấp thuận đổi chuyến. Kiểm tra điều kiện, số chỗ, hành khách và giá tại thời điểm lưu. Nếu không đủ điều kiện, giữ nguyên đơn và chỗ cũ. Khi thành công, chuyển chỗ và cập nhật giá cùng lúc, giữ mã đơn và lịch sử thu tiền.
- So sánh giá mới với **Số tiền còn giữ**. Ví dụ, đơn đang giữ 5 triệu đồng đổi sang chuyến giá 7 triệu thì còn thu 2 triệu, giá 5 triệu thì không chênh lệch, giá 4 triệu thì chờ hoàn 1 triệu.
- Tạm chặn tạo thanh toán mới khi đang đồng bộ thay đổi. Nếu Payment gặp lỗi, giữ chuyến mới và thử lại đồng bộ. Kết thúc khi Payment đã đồng bộ và khoản còn thu hoặc phải hoàn đã cập nhật. Việc khách trả thêm hoặc nhân viên thực hoàn diễn ra riêng.

### 5. Ghi nhận hoàn tiền thủ công

- Nhân viên thực trả bên ngoài hệ thống rồi lập [Phiếu hoàn tiền](manual-booking-refunds.md). Payment kiểm tra hạn mức tại thời điểm ghi, kể cả khi nhiều người cùng lập phiếu. Phân biệt thao tác gửi lại với hai lần thực trả độc lập có cùng số tiền.
- Khi mất phản hồi, tra lại phiếu đã lưu tại Payment. Nếu đã có phiếu, dùng kết quả đó cập nhật Booking. Nếu cần gửi lại cùng yêu cầu, giữ nguyên khóa chống trùng. Kết thúc khi Booking phản ánh đúng phiếu và số tiền còn giữ.
- Lỗi cập nhật Booking được thử lại. Khi Media gặp lỗi, cho phép bổ sung chứng từ sau. Không hủy phiếu hợp lệ do lỗi đồng bộ hoặc lỗi chứng từ. Việc hủy một phiếu ghi sai vẫn theo quy trình nghiệp vụ hiện có.

### Quản lý Saga và thông báo

- Thêm **Quản lý Saga** trong nhóm **Quản trị** tại `/dashboard/sagas`. Tái sử dụng bảng, bộ lọc, phân trang, nhãn trạng thái và bảng chi tiết bên phải của dashboard như trang Nhật ký hệ thống.
- Bốn thẻ thống kê gồm **Đang xử lý**, **Đang chờ**, **Cần can thiệp** và **Hoàn thành**. Phân biệt trạng thái chờ khách với lỗi cần xác minh. Giữ kết quả chi tiết của lần chạy để phân biệt thành công, thất bại và đã bù trừ.
- Ưu tiên các lần chạy cần can thiệp. Bảng hiển thị nghiệp vụ, mã tham chiếu, bước hiện tại, trạng thái, số lần thử và thời điểm cập nhật. Tìm theo mã Saga, mã đơn, mã chuyến hoặc mã thanh toán. Lọc theo nghiệp vụ, trạng thái và khoảng thời gian.
- Chọn một dòng hoặc mở liên kết trực tiếp để xem đúng lần chạy trong `DashboardSheet`. Hiển thị thời điểm bắt đầu, tiến trình từng bước, service liên quan, số lần thử, thông tin lỗi đã lọc, lịch sử can thiệp và thao tác được phép. Với hủy chuyến, hiển thị tiến độ tổng hợp, danh sách Saga con và liên kết đến từng đơn theo quyền.
- Trang đơn đặt tour, điều hành chuyến, thanh toán và hoàn tiền hiển thị trạng thái đồng bộ hoặc cảnh báo khi cần. Người có quyền xem Saga có thể mở chi tiết. Giao diện khách hàng chỉ dùng thông báo nghiệp vụ và hướng dẫn hành động, không lộ lỗi kỹ thuật.
- Dùng [thông báo trong ứng dụng](in-app-notifications.md) và SSE để báo cho người có quyền xử lý khi hết lượt thử mà cần can thiệp, bù trừ thất bại hoặc không thể xác minh kết quả tài chính. Liên kết mở đúng lần chạy. Không cảnh báo khi đang thử lại bình thường, thử lại thành công hoặc chờ khách thanh toán.
- Với cả năm luồng, trách nhiệm gửi thông báo được bàn giao khi yêu cầu gửi đã lưu bền vững trong Outbox. Notification xử lý chuyển phát và thử lại độc lập. Lỗi gửi thư hay thông báo không đảo ngược đơn hoặc số tiền.

## Quyền và contract liên quan

### Quyền quản trị

| Quyền          | Phạm vi                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------- |
| `SAGA_READ`    | Xem menu, thống kê, danh sách, tiến trình, lỗi đã lọc và lịch sử can thiệp                         |
| `SAGA_RETRY`   | Thử lại đúng bước đồng bộ an toàn hoặc bước bù đã thất bại                                         |
| `SAGA_RESOLVE` | Kiểm tra lại kết quả tại service sở hữu dữ liệu và xác nhận thành công hoặc thất bại đã kiểm chứng |

- Tích hợp ba quyền độc lập vào hệ thống phân quyền hiện tại. Kiểm tra quyền tại giao diện và BFF, kể cả truy cập trực tiếp qua thông báo. Dữ liệu và thao tác thanh toán, hoàn tiền vẫn cần quyền nghiệp vụ tương ứng.
- Mỗi lần can thiệp phải có lý do. Lấy người thao tác từ phiên xác thực, kiểm tra lại trạng thái và phiên bản lần chạy trước khi áp dụng. Nếu trạng thái đã đổi, từ chối quyết định cũ và hiển thị tiến độ mới. Ghi người thực hiện, thời điểm, lý do, bước, thao tác và kết quả vào lịch sử và [Nhật ký hệ thống](../adr/0008-system-audit-logs.md).
- Không cho sửa dữ liệu Saga trực tiếp, tùy ý bỏ qua bước, ép cả quy trình thành công hoặc tạo lại giao dịch tài chính chưa xác minh.

### Giao tiếp giữa các thành phần

| Bên gọi và bên xử lý                      | Nội dung cần bảo đảm                                                                                                                                                                                                             |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Khách hàng → BFF → Booking                | Yêu cầu đặt tour mang lựa chọn thanh toán và khóa chống trùng. Phản hồi cho phép tra cứu đơn, hạn giữ chỗ và tình trạng tạo thanh toán kể cả khi chưa có QR. Dùng lại khả năng xem, thử lại, cấp mã và theo dõi kết quả hiện có. |
| Dashboard → BFF → Booking                 | Truy vấn thống kê, danh sách phân trang, chi tiết và quan hệ cha con. Thao tác can thiệp xác định lần chạy, bước, chiều thực hiện hoặc bù, phiên bản đang xem, lý do và kết quả đã kiểm chứng khi cần.                           |
| Booking ↔ Payment                         | Dùng gRPC để gửi lệnh và tra cứu kết quả theo định danh ổn định. Phân biệt mã đơn, khoản cần thu, yêu cầu thanh toán, giao dịch nhận tiền và phiếu hoàn. Payment sở hữu số liệu thu, đối soát và phiếu hoàn.                     |
| Payment → Booking                         | Dùng Outbox và Kafka cho các thay đổi thanh toán, đối soát và hoàn tiền. Booking xác thực, đối chiếu đúng thao tác và chuyển kết quả cho Saga. Sự kiện trùng, cũ hoặc mâu thuẫn không được ghi đè kết quả mới.                   |
| Payment ↔ Media                           | Giữ quyền truy cập chứng từ riêng tư và hỗ trợ bổ sung chứng từ vào phiếu đã lập.                                                                                                                                                |
| Service nghiệp vụ → Notification và Audit | Lưu yêu cầu gửi cùng thay đổi nghiệp vụ tương ứng. Chuyển đúng tham chiếu, đúng người nhận và tránh gửi trùng khi khôi phục.                                                                                                     |

Giữ tương thích với các contract đang dùng khi có thể. Ưu tiên mở rộng luồng hiện có, tách dữ liệu trả cho khách khỏi lịch sử kỹ thuật dành cho quản trị viên.

## Quyết định triển khai

### Quyền sở hữu và lưu tiến độ

Booking dùng PostgreSQL và [khung điều phối dùng chung](saga.md) theo [ADR 0005](../adr/0005-saga-orchestration.md). Năm định nghĩa thuộc Booking.

| Định nghĩa                     | Phạm vi một lần chạy                                                        |
| ------------------------------ | --------------------------------------------------------------------------- |
| `BookingCheckoutSaga`          | Một lần đặt tour và giữ chỗ đến khi đơn được xác nhận hoặc kết thúc giữ chỗ |
| `BookingPaymentSettlementSaga` | Xử lý kết quả chuyển khoản, kể cả kết quả đến sau khi đơn mất hiệu lực      |
| `DepartureCancellationSaga`    | Một lần hủy chuyến với các lần chạy con theo từng đơn bị ảnh hưởng          |
| `BookingDepartureChangeSaga`   | Một lần đổi chuyến và đồng bộ khoản chênh lệch                              |
| `BookingRefundSaga`            | Một lần ghi nhận hoàn tiền thủ công và đồng bộ phiếu                        |

- Ghi việc khởi tạo Saga cùng giao dịch cục bộ với thay đổi nghiệp vụ khởi đầu khi có thay đổi tương ứng. Worker chỉ xử lý sau khi commit. Kết thúc giao dịch và giải phóng khóa trước khi gọi service khác. Không giữ khóa đơn suốt thời gian chờ khách.
- Áp dụng [chống trùng và thử lại](../adr/0004-request-retries-and-idempotency.md). Cùng chủ thể, nghiệp vụ, khóa và nội dung trả lại kết quả cũ. Dùng lại khóa với nội dung khác bị từ chối. Giữ riêng khóa bước thực hiện và bước bù qua mọi lần thử, kể cả sau khi khởi động lại. Service nhận lệnh cũng phải chống trùng.
- Theo [ADR 0007](../adr/0007-payment-reconciliation.md), cấp lại QR tạo yêu cầu thanh toán mới cho cùng khoản cần thu. Cọc và phần còn lại là hai khoản riêng. Việc nhận tiền và quyết định giữ chỗ có thể có kết quả khác nhau.
- Hai thao tác đổi chuyến cạnh tranh trên cùng trạng thái đơn chỉ được thành công một lần. Khi hủy chuyến trùng với thanh toán, kiểm tra lại trạng thái có hiệu lực trước khi xác nhận. Khi hoàn đồng thời, Payment khóa và kiểm tra hạn mức trong giao dịch cục bộ.
- Mở rộng thư viện cho cả PostgreSQL và MongoDB với cùng hành vi truy vấn, thống kê, tham chiếu nghiệp vụ, liên kết cha con, lịch sử từng bước, lỗi đã lọc, thử lại thủ công bước đồng bộ an toàn và giới hạn chạy đồng thời. Giữ quy tắc đơn, chuyến và tiền tại service nghiệp vụ. Không lưu bản sao chứng từ, thông tin cá nhân dư thừa hoặc toàn bộ nội dung lệnh trong log.

### Phục hồi và bù trừ

| Kết quả quan sát được                                       | Xử lý                                                                                                 |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Có xác nhận bước đã thành công                              | Lưu kết quả và tiếp tục từ bước kế tiếp.                                                              |
| Lỗi tạm thời, chắc chắn chưa thực hiện                      | Thử lại khi thao tác an toàn, còn lượt và còn hạn.                                                    |
| Mất phản hồi, hết thời gian gọi hoặc worker mất quyền xử lý | Xác minh tại service sở hữu dữ liệu trước khi gửi lại hoặc bù. Nếu chưa đủ căn cứ, dừng để can thiệp. |
| Từ chối nghiệp vụ dứt khoát                                 | Dừng bước tiếp theo và chỉ bù những bước đã thành công có hành động bù an toàn, theo thứ tự ngược.    |
| Hết lượt đồng bộ mà vẫn cần xử lý hoặc bước bù thất bại     | Giữ kết quả đã đạt, ghi nhận bước cần can thiệp và cho phép tiếp tục đúng bước theo quyền.            |

Tín hiệu đến trước khi ghi xong trạng thái chờ phải được giữ để áp dụng đúng một lần. Bản trùng không làm tiến trình chạy lại. Tín hiệu muộn hoặc mâu thuẫn cần tra cứu được. Khoản tiền thực nhận muộn vẫn phải được xử lý kể cả khi lần giữ chỗ đã kết thúc. Khi nhiều worker cùng chạy, chỉ kết quả của worker còn quyền xử lý mới được cập nhật.

### Giá trị mặc định và giới hạn

| Tham số                                                   | Giá trị                                                                              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Tạo thanh toán cho đơn đang giữ chỗ                       | Tự thử lại an toàn đến hạn giữ chỗ ban đầu nếu đơn còn đủ điều kiện                  |
| Đồng bộ thanh toán, hủy chuyến, đổi chuyến hoặc hoàn tiền | Tối đa 10 lần cho mỗi bước, tính cả lần đầu                                          |
| Bù trừ                                                    | Tối đa 5 lần cho mỗi bước, tính cả lần đầu                                           |
| Khoảng chờ giữa các lần thử                               | Tăng dần, tối đa 60 giây                                                             |
| Một lần gọi gRPC                                          | 10 giây                                                                              |
| Quyền xử lý của worker                                    | 30 giây                                                                              |
| Quét việc đến hạn                                         | Mỗi giây, lấy tối đa 50 lần chạy mỗi lượt                                            |
| Xử lý đồng thời                                           | Tối đa 10 Saga trên mỗi instance Booking, trong đó tối đa 5 Saga con của cùng chuyến |
| Lưu lịch sử Saga và khóa khởi tạo                         | 90 ngày kể từ khi kết thúc                                                           |

Cho phép cấu hình các giới hạn kỹ thuật qua `.env` của service. Đây là mặc định cho phần tích hợp Booking. Chỉ Saga tự thử lại các lệnh do mình điều phối. Thời hạn nghiệp vụ lấy từ đơn và yêu cầu thanh toán, không tính lại khi thử lại, cấp QR hoặc khởi động lại. Chờ can thiệp đến khi được xử lý không làm kéo dài thời hạn giữ chỗ. Không tự dọn lần chạy còn dang dở. Nhật ký kiểm toán và giao dịch tài chính giữ chính sách lưu trữ riêng.

### Thay thế luồng hiện có

- Áp dụng trực tiếp cho cả năm quy trình. Loại bỏ lời gọi tự tạo thanh toán của frontend sau khi tạo đơn. Giữ thao tác chủ động của khách và nhân viên.
- Loại bỏ phần xử lý đã chuyển sang Saga trong `booking_payment_revisions`, `syncRevisions()` và `BookingHoldExpiryService`. Kiểm tra cả đường xử lý hết hạn khi đọc đơn. Mỗi thao tác có một cơ chế điều phối. Giữ xử lý hết hạn yêu cầu của khách và các tác vụ ngoài phạm vi năm luồng.
- Giữ consumer Kafka của Booking, worker xử lý hết hạn yêu cầu thanh toán của Payment, các Outbox và cơ chế chống trùng nghiệp vụ. Kết nối kết quả với đúng Saga thay vì chạy hai đường đồng bộ.
- Dự án chưa vận hành production và chưa có đơn thực tế. Giữ dữ liệu thử nghiệm, xử lý an toàn công việc đang dang dở, áp dụng Saga cho thao tác mới thuộc phạm vi trên đơn cũ. Không tạo lại Saga cho lịch sử đã kết thúc hoặc phát lại lệnh tài chính.

## Kiểm chứng

Kiểm tra hành vi qua giao diện công khai của từng phạm vi. Sau thao tác, đọc lại kết quả như người dùng hoặc service gọi API. Với lỗi và thao tác bị từ chối, kiểm tra cả dữ liệu phải giữ nguyên. Tránh phụ thuộc tên hàm nội bộ, thứ tự gọi repository hoặc cấu trúc bảng.

1. **HTTP của BFF cho cả năm luồng.** Mở rộng các ca tích hợp đặt tour của khách, thanh toán đơn, điều hành chuyến, đổi chuyến và chứng từ hoàn tiền. Dùng phiên khách hàng và nhân viên, Booking và Payment qua gRPC, PostgreSQL, Kafka, đồng hồ điều khiển được và webhook SePay giả lập. Tận dụng khả năng phát lại sự kiện, dừng rồi mở lại consumer và mô phỏng mất phản hồi sau khi ghi. Đọc lại đơn, chỗ, giao dịch, phiếu, tiến độ, cảnh báo và nhật ký qua API. Dùng dữ liệu cô lập, không chuyển tiền hoặc gửi thư thật.
2. **Trình duyệt cho giao diện và thông báo.** Dùng lại cách kiểm tra chuông thông báo, liên kết đến đơn và chứng từ hoàn tiền. Kiểm tra đóng rồi mở lại trang đặt tour, điều hướng trực tiếp, bộ lọc, bảng chi tiết, phân quyền, cập nhật SSE và hướng dẫn cho khách khi cần đối soát.
3. **Giao diện công khai của thư viện trên PostgreSQL và MongoDB.** Chạy chung bộ tình huống như các kiểm thử khởi tạo trong giao dịch, phục hồi worker, nhận tín hiệu, bù trừ và đối soát hiện có. Bổ sung truy vấn lịch sử, quan hệ cha con, giới hạn đồng thời, thử lại thủ công và dọn dữ liệu. Dùng ví dụ thanh toán qua Kafka để kiểm tra tín hiệu sớm, muộn, trùng và mâu thuẫn.

## Tiêu chí nghiệm thu

### Đặt tour và thanh toán

- [x] Khách đóng trang ngay sau khi tạo đơn. Khi mở lại, khách thấy đúng mã đơn, hạn ban đầu và yêu cầu thanh toán do backend đã tạo mà không cần trình duyệt gửi lệnh thứ hai.
- [x] Khi Payment tạm ngừng 10 phút trong khoảng giữ chỗ 30 phút, khách vẫn thấy mã đơn và trạng thái đang tạo thanh toán. Khi Payment phục hồi, lần thử của khách và worker không tạo trùng yêu cầu.
- [x] Gửi lại cùng thao tác tạo đơn trả về cùng kết quả. Thay nội dung với cùng khóa bị từ chối và không giữ thêm chỗ.
- [x] Đơn miễn phí đủ điều kiện được xác nhận ngay, không sinh QR. Đơn nhân viên tạo hộ giữ đúng hạn và mức thu đã thỏa thuận.
- [x] QR hết hạn trong khi đơn vẫn còn hạn. Khách cấp lại được mã mới cho cùng khoản cần thu, hạn giữ chỗ không đổi. Mở lại mã mới còn hiệu lực không tạo thêm mã.
- [x] Đổi từ cọc sang trả toàn bộ khi đủ điều kiện đóng khoản cũ và tạo đúng khoản mới. Không thu trùng khi sự kiện về từ mã cũ.
- [x] Cọc đủ hoặc trả toàn bộ xác nhận đơn đúng một lần. Xác nhận thủ công không tạo khoản thu. Hết hạn cũ không hủy đơn đã xác nhận còn nợ.
- [x] Đơn vẫn chờ khi hết hạn được hủy và trả chỗ đúng một lần dù worker và thao tác xem đơn cùng phát hiện hết hạn. Ngừng tạo QR và đồng bộ đóng yêu cầu thu khi Payment phục hồi.

### Chuyển khoản và đối soát

- [x] Ngân hàng ghi nhận đúng hạn và đơn vẫn đủ điều kiện khi nhận kết quả. Dù webhook và tác vụ tra cứu cùng phát hiện giao dịch, số tiền chỉ được ghi nhận một lần.
- [x] Ngân hàng ghi nhận lúc 10:29:59, đơn đã hết hạn và trả chỗ lúc 10:30, kết quả đến lúc 10:30:03. Chỗ không bị lấy lại, tiền thực nhận vẫn tra được và chuyển sang cần đối soát.
- [x] Tiền chuyển sau hạn hoặc sau khi đơn bị hủy không tự xác nhận đơn hay hoàn tiền. Nếu đã ghép nhầm, liên kết được gỡ và nhân viên nhận thông báo. Khách thấy hướng dẫn phù hợp.
- [x] Hai mã của cùng khoản đều nhận được tiền. Chỉ một giao dịch được dùng để thanh toán khoản đó, giao dịch còn lại được giữ để kiểm tra.
- [x] Hủy chuyến trong khi đang nhận kết quả thanh toán không xác nhận đơn trên chuyến đã hủy. Phát lại sự kiện không ghi thu, gỡ liên kết hay tạo cảnh báo trùng.

### Hủy chuyến, đổi chuyến và hoàn tiền

- [x] Danh sách ảnh hưởng thay đổi sau khi xem trước thì phải xem lại. Hủy chuyến và khởi hành cạnh tranh không thể cùng thành công.
- [x] Với chuyến có 100 đơn và một đơn lỗi đồng bộ, các đơn khác vẫn tiến triển. Chuyến vẫn đóng bán. Khôi phục chỉ tiếp tục phần còn thiếu, không tạo trùng việc hoặc thông báo.
- [x] Đơn giữ chỗ chưa thu tiền được hủy. Đơn đã xác nhận hoặc đã trả tiền còn quyền lựa chọn. Saga cha có thể kết thúc phần hệ thống trong khi tiến độ giải quyết quyền lợi khách vẫn còn mở.
- [x] Đơn đã đổi sang chuyến khác cũng bị hủy vẫn tra được riêng tiến độ của từng lần hủy và từng Saga con.
- [x] Chuyến đích hết chỗ trước khi lưu thì đơn, giá và chỗ cũ còn nguyên. Hai yêu cầu đổi cạnh tranh trên cùng trạng thái đơn chỉ có một yêu cầu thành công.
- [x] Với số tiền còn giữ 5 triệu đồng, đổi sang chuyến 7, 5 hoặc 4 triệu lần lượt cho kết quả còn thu 2 triệu, không chênh lệch hoặc chờ hoàn 1 triệu. Mã đơn và lịch sử tiền không đổi.
- [x] Sau khi chuyển chỗ, Payment bị gián đoạn. Đơn vẫn ở chuyến mới, chưa thể tạo yêu cầu thu theo giá cũ. Phục hồi đồng bộ đúng giá mới mà không chuyển chỗ lần nữa.
- [x] Payment đã lưu phiếu nhưng Booking mất phản hồi. Tra lại hoặc gửi lại cùng thao tác chỉ có một phiếu, số tiền đã hoàn và số tiền còn giữ được cập nhật đúng một lần.
- [x] Hai phiếu cạnh tranh cho phần hạn mức cuối không thể làm tổng hoàn vượt hạn mức. Hai khoản thực trả độc lập cùng số tiền vẫn được ghi nhận khi còn đủ hạn mức.
- [x] Media lỗi không làm mất hiệu lực phiếu. Nhân viên có quyền bổ sung được chứng từ sau khi phục hồi. Khách và người thiếu quyền không đọc được tệp riêng tư.
- [x] Khi Notification tạm ngừng, nghiệp vụ đã lưu yêu cầu gửi vẫn hoàn tất. Sau phục hồi, đúng người nhận được thông báo, không phát sinh thông báo trùng cho cùng sự kiện.

### Phục hồi và kiểm soát đồng thời

- [x] Giao dịch khởi tạo bị hủy không để lại lần chạy có thể phát lệnh. Khi commit thành công rồi service dừng, worker tiếp tục được từ tiến độ đã lưu.
- [x] Khi worker mất quyền xử lý giữa lúc gọi Payment, kết quả đến muộn không ghi đè quyết định mới. Khởi động lại không đặt lại hạn, không chạy lại bước thành công và không giữ khóa đơn trong lúc chờ Payment.
- [x] Tín hiệu sớm được xử lý khi bước sẵn sàng. Tín hiệu trùng chỉ có một tác động. Tín hiệu muộn hoặc mâu thuẫn tra cứu được mà không làm lùi tiến độ.
- [x] Lỗi tạm thời an toàn được thử lại theo khoảng chờ tăng dần trong hạn. Với mặc định, mỗi bước đồng bộ dừng sau tối đa 10 lần và mỗi bước bù sau tối đa 5 lần. Không nhân số lần thử qua các tầng.
- [x] Mất phản hồi sau khi đã ghi dẫn đến xác minh. Khi chưa rõ kết quả, không tự bù hay phát lại khoản tiền. Từ chối dứt khoát chỉ bù các bước an toàn theo thứ tự ngược.
- [x] Với nhiều hơn 50 việc đến hạn, mỗi lượt lấy tối đa 50. Trên mỗi instance có tối đa 10 Saga chạy đồng thời, trong đó tối đa 5 Saga con của cùng chuyến. Thay đổi cấu hình có hiệu lực mà không đổi thời hạn nghiệp vụ.
- [x] Trên cả hai kho, cùng bộ tình huống cho kết quả tương đương về lọc, phân trang, thống kê, liên kết cha con, lịch sử, phục hồi và thử lại an toàn.
- [x] Với cấu hình mặc định, lịch sử đủ 90 ngày sau khi kết thúc được dọn. Lần chạy đang chờ can thiệp, giao dịch tài chính và nhật ký kiểm toán vẫn tuân theo quy tắc lưu riêng.
- [x] Trên dữ liệu thử nghiệm đã có, thao tác mới thuộc phạm vi dùng Saga. Không phát lại lịch sử thu hoặc hoàn tiền. Hết hạn yêu cầu của khách và hết hạn QR vẫn hoạt động độc lập.

### Dashboard, quyền và cảnh báo

- [x] Người có quyền xem truy cập được trang Quản lý Saga, bốn thẻ thống kê và bảng ưu tiên việc cần can thiệp. Tìm theo từng loại mã, lọc kết hợp và chuyển trang trả đúng dữ liệu.
- [x] Chọn dòng, mở liên kết trực tiếp hoặc mở từ thông báo đều hiển thị đúng tiến trình, lỗi đã lọc, số lần thử và lịch sử can thiệp. Saga hủy chuyến cho phép theo dõi từng đơn theo quyền.
- [x] Trang nghiệp vụ hiển thị cảnh báo khi có việc liên quan. Khách chỉ thấy hướng dẫn nghiệp vụ. Người thiếu quyền không thể lấy dữ liệu nội bộ qua URL hoặc gọi API trực tiếp.
- [x] Người chỉ có quyền xem không thể can thiệp. Quyền thử lại không cho phép xác nhận kết quả. Quyền Saga không thay thế quyền thanh toán, hoàn tiền hoặc xem chứng từ.
- [x] Can thiệp thiếu lý do hoặc dựa trên phiên bản cũ bị từ chối. Hai quản trị viên cùng xử lý một bước không thể áp dụng hai quyết định. Can thiệp hợp lệ có đủ dấu vết kiểm toán.
- [x] Thử lại đúng bước đồng bộ an toàn hoặc bước bù lỗi không lặp bước thành công. Xác nhận kết quả đã kiểm chứng tiếp tục hoặc bù đúng quy tắc. Không có thao tác ép thành công cả quy trình.
- [x] Chỉ người có quyền xử lý nhận cảnh báo thời gian thực khi cần can thiệp. Các lần thử bình thường, thử thành công và chờ khách thanh toán không tạo cảnh báo sự cố.

## Ngoài phạm vi

- Thay đổi chính sách giữ chỗ, cọc, giá, điều kiện đổi hoặc hủy chuyến và hạn mức hoàn tiền.
- Tự chuyển tiền cho khách, khôi phục chỗ đã trả hoặc buộc khách thanh toán chênh lệch trước khi đổi chuyến.
- Xây service điều phối độc lập, thay thế Kafka, Outbox hoặc chuyển toàn bộ nghiệp vụ ngoài năm luồng sang Saga.
- Cờ bật tắt riêng từng luồng, duy trì song song hai cơ chế điều phối, chuyển hàng loạt đơn thử nghiệm thành Saga hoặc xóa dữ liệu hiện có.

## Ghi chú

Đặc tả này mở rộng phạm vi sử dụng của thư viện Saga cho Booking. Phân biệt [trạng thái chuyến và tiến độ giải quyết từng đơn](../adr/0012-departure-operation-status.md), kể cả khi một lần chạy kỹ thuật đã kết thúc. Dùng các thuật ngữ về đơn đặt tour, khoản cần thu, giao dịch nhận tiền và phiếu hoàn theo [từ điển nghiệp vụ](../GLOSSARY.md).

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi nghiệp vụ sau bốn vòng thống nhất.
