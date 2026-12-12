# Gửi email, chuyển nhật ký và thử lại yêu cầu

**Status:** resolved

## Mục tiêu và phạm vi

### Vấn đề

Quản trị viên có thể tạo tài khoản thành công nhưng lời mời bị mất nếu Identity dừng trước khi gọi Notification. Khi chờ email xác thực hoặc đặt lại mật khẩu, người dùng cũng có thể gặp lỗi do dịch vụ gửi thư tạm thời gián đoạn.

Nếu mất phản hồi sau khi lưu, khách gửi tư vấn không biết phiếu đã được tiếp nhận chưa. Khách có thể phải chờ 5 phút để thử lại hoặc tạo thêm phiếu cho cùng một yêu cầu. Nhân viên tạo hành trình, lịch khởi hành hay trang nội dung cũng có thể tạo trùng khi bấm lại.

### Giải pháp

Lưu yêu cầu gửi email trước khi phản hồi, xử lý nền và cho quản trị viên theo dõi trạng thái lời mời. Dùng chung cơ chế điều phối với nhật ký quản trị, giữ chính sách thử lại riêng cho từng loại dữ liệu. Với thao tác tạo mới, dùng khóa chống trùng để nhận lại kết quả đã lưu. Với thao tác đọc và xác nhận ảnh, tự thử lại có giới hạn khi lỗi tạm thời.

### Câu chuyện người dùng

1. Là khách đăng ký tài khoản, tôi muốn yêu cầu xác thực được giữ lại khi dịch vụ email gián đoạn để có thể hoàn tất đăng ký khi dịch vụ hoạt động trở lại.
2. Là người quên mật khẩu, tôi muốn nhận được liên kết đặt lại sau một lỗi gửi tạm thời để có thể khôi phục quyền truy cập.
3. Là người đăng nhập bằng Google cần xác nhận email, tôi muốn tiếp tục nhận hướng dẫn xác nhận để hoàn tất đăng nhập.
4. Là quản trị viên, tôi muốn lưu tài khoản nội bộ cùng lời mời và nhật ký để có thể rời màn hình ngay sau khi tạo tài khoản.
5. Là nhân viên quản lý khách hàng, tôi muốn lời mời khách hàng tiếp tục được gửi sau khi dịch vụ khởi động lại để không phải tạo lại tài khoản.
6. Là quản trị viên, tôi muốn phân biệt thư đang gửi, đã gửi và gửi thất bại để biết khi nào cần can thiệp.
7. Là quản trị viên, tôi muốn thấy trạng thái lời mời tự cập nhật trên trang danh sách đang xem để không phải mở từng hồ sơ.
8. Là quản trị viên, tôi muốn ngừng theo dõi lời mời khi người nhận đã kích hoạt tài khoản để tập trung vào các tài khoản còn chờ.
9. Là người yêu cầu gửi lại email, tôi muốn biết khi nào có thể gửi lại để tránh yêu cầu thêm thư khi lượt trước vẫn đang xử lý.
10. Là người nhận email, tôi muốn các lần hệ thống tự thử lại giữ cùng liên kết để không phải chọn giữa nhiều liên kết khác nhau.
11. Là người chủ động yêu cầu thư mới, tôi muốn liên kết cũ mất hiệu lực ngay để chỉ dùng thư mới nhất.
12. Là người đã đổi mật khẩu, tôi muốn hệ thống dừng gửi thư đặt lại mật khẩu cũ để tránh nhầm lẫn.
13. Là quản trị viên, tôi muốn dừng những lời mời không còn hợp lệ sau khi khóa hoặc xóa tài khoản để tránh mời người nhận kích hoạt tài khoản đó.
14. Là khách gửi yêu cầu tư vấn, tôi muốn nhận lại kết quả của phiếu đã lưu sau khi mất mạng để không tạo hai phiếu.
15. Là khách gửi yêu cầu tư vấn, tôi muốn thử lại ngay khi hệ thống xác định phiếu chưa lưu để không phải chờ hết thời gian giới hạn.
16. Là khách đã chọn chuyến khởi hành, tôi muốn biết yêu cầu đang được xử lý để không gửi thêm phiếu trong lúc chờ.
17. Là nhân viên tư vấn, tôi muốn thử lại thao tác tạo phiếu từ dashboard để không nhập trùng nhu cầu của khách.
18. Là người quản lý hành trình, tôi muốn nhận lại đúng hành trình vừa tạo nếu mất phản hồi để không phát sinh bản sao.
19. Là người quản lý lịch khởi hành, tôi muốn phân biệt thử lại và tạo chuyến mới cùng ngày để giữ đúng số chuyến dự kiến.
20. Là người biên tập, tôi muốn nhận lại kết quả tạo trang nội dung khi kết nối phục hồi để tiếp tục soạn thảo trên đúng trang.
21. Là người đang nhập liệu, tôi muốn giữ nội dung trên biểu mẫu khi lần thử tự động thất bại để có thể gửi lại thủ công.
22. Là người vừa tải lại tab, tôi muốn có thể gửi lại cùng nội dung với khóa cũ để tránh tạo trùng mà trình duyệt không phải lưu thông tin cá nhân.
23. Là người dùng chung thiết bị, tôi muốn khóa quản trị được xóa khi đăng xuất hoặc đổi tài khoản để tách biệt công việc giữa các phiên.
24. Là người quản lý dữ liệu, tôi muốn hệ thống kiểm tra lại quyền trước khi trả kết quả cũ để chỉ đúng người có quyền được xem kết quả.
25. Là người dùng tra cứu dữ liệu, tôi muốn hệ thống tự thử lại khi kết nối gián đoạn ngắn để giảm số lần phải tải lại trang.
26. Là người biên tập, tôi muốn xác nhận lại ảnh đã tải lên khi nhà cung cấp phản hồi chậm để tránh tải lại cùng tệp.
27. Là nhân viên phân công tư vấn, tôi muốn hệ thống thử tra lại người phụ trách khi Identity tạm thời không phản hồi để tiếp tục thao tác.
28. Là người xem nhật ký quản trị, tôi muốn mỗi thay đổi xuất hiện một lần sau khi Audit phục hồi để đối chiếu được lịch sử.
29. Là người vận hành, tôi muốn tiến trình khác tiếp tục công việc khi tiến trình đang gửi dừng đột ngột để các yêu cầu không bị bỏ quên.
30. Là người vận hành, tôi muốn được cảnh báo về lỗi kéo dài và tra cứu các lần gửi thất bại để xác định yêu cầu cần xử lý.
31. Là quản trị viên, tôi muốn xem được trạng thái lời mời mới nhất sau khi dọn dữ liệu gửi thư để biết khách hàng nào vẫn cần hỗ trợ.

## Hành vi mong muốn

### Email tài khoản

- Identity lưu [yêu cầu gửi email](../GLOSSARY.md#email-tài-khoản) trước khi phản hồi cho giao diện. Khi tạo tài khoản nội bộ hoặc khách hàng có lời mời, tài khoản, sự kiện nhật ký và yêu cầu gửi lời mời được ghi trong cùng giao dịch.
- Lời mời kích hoạt, xác thực đăng ký, đặt lại mật khẩu và xác nhận đăng nhập Google đều được gửi nền. Mỗi yêu cầu được gửi tối đa 6 lần, gồm lần đầu và tối đa 5 lần thử lại khi lỗi tạm thời. Thời gian chờ lần lượt là 5, 15, 30, 60 và 180 giây, có thêm độ lệch ngẫu nhiên. Dừng ngay khi xác định dữ liệu hoặc cấu hình không hợp lệ.
- Nếu quá 15 phút từ khi tiếp nhận mà chưa bắt đầu lượt gửi đầu tiên, chuyển yêu cầu sang `failed`. Liên kết có hiệu lực 30 phút từ lúc bắt đầu lượt gửi đầu tiên. Các lần thử tự động giữ nguyên liên kết, nội dung và khóa chống trùng, không gia hạn liên kết.

### Gửi lại và kiểm tra hiệu lực

Với cùng người nhận và mục đích, chỉ cho gửi lại khi yêu cầu trước đã ở trạng thái `sent` hoặc `failed` và đã qua ít nhất 60 giây từ khi tiếp nhận yêu cầu đó. Nếu vẫn `pending` sau 60 giây, tiếp tục chờ. Quy tắc này áp dụng cho cả bốn loại email.

Khi chấp nhận yêu cầu mới, cấp khóa gửi mới và vô hiệu hóa ngay liên kết trước. Nếu nhà cung cấp đã nhận thư cũ nhưng phản hồi muộn, người nhận có thể nhận cả hai thư. Chỉ liên kết mới nhất còn hiệu lực. Phản hồi muộn của thư cũ không được cập nhật trạng thái của thư mới.

Trước mỗi lần gửi, kể cả khi tiến trình khác tiếp quản, kiểm tra lại điều kiện của yêu cầu.

| Điều kiện                                          | Xử lý                                             |
| -------------------------------------------------- | ------------------------------------------------- |
| Tài khoản đã kích hoạt                             | Hủy lời mời kích hoạt còn chờ                     |
| Tài khoản đã khóa hoặc xóa                         | Hủy các email liên quan còn chờ                   |
| Mật khẩu đã đổi                                    | Hủy email đặt lại mật khẩu cũ                     |
| Có yêu cầu mới hơn cho cùng người nhận và mục đích | Hủy yêu cầu cũ                                    |
| Liên kết đã hết hạn                                | Dừng gửi, không tạo liên kết khác cho lần thử này |
| Quá 15 phút mà chưa bắt đầu lượt gửi đầu tiên      | Ghi nhận `failed`                                 |

### Hiển thị trạng thái lời mời

Danh sách tài khoản nội bộ và khách hàng hiển thị trạng thái lời mời mới nhất cho tài khoản chưa kích hoạt. Khi đã kích hoạt thì ẩn trạng thái. Các luồng công khai tiếp tục dùng thông báo chung và cho phép gửi lại theo điều kiện trên.

| Trạng thái | Ý nghĩa trên giao diện quản trị            | Thao tác               |
| ---------- | ------------------------------------------ | ---------------------- |
| `pending`  | Đang gửi                                   | Chờ xử lý              |
| `sent`     | Đã gửi, nhà cung cấp đã xác nhận tiếp nhận | Gửi lại khi đủ 60 giây |
| `failed`   | Gửi thất bại, đã dừng thử gửi              | Gửi lại khi đủ 60 giây |

Khi tab đang hoạt động và trang danh sách đang xem có ít nhất một lời mời `pending`, TanStack Query tải lại danh sách mỗi 5 giây. Mỗi lượt chỉ gọi một API với đúng trang và bộ lọc hiện tại, dù có nhiều lời mời đang chờ. Tạm dừng khi tab không hoạt động và dừng khi trang đang xem không còn lời mời `pending`. Trạng thái tài khoản chưa kích hoạt tự nó không làm phát sinh lượt tải lại.

### Vận hành và lưu trữ Outbox

Identity chạy các tác vụ gửi email và chuyển nhật ký trong cùng ứng dụng. Mỗi tiến trình phải nhận khóa có thời hạn trước khi xử lý một mục. Nếu tiến trình dừng, tiến trình khác có thể tiếp quản khi khóa hết hạn. Kết quả đến muộn từ tiến trình đã mất khóa không được ghi đè kết quả của tiến trình tiếp quản.

Với sự kiện nhật ký, thử lại vô thời hạn khi lỗi tạm thời, tăng dần khoảng chờ đến tối đa 60 giây và thêm độ lệch ngẫu nhiên. Khi gặp lỗi vĩnh viễn, dừng tự gửi và giữ sự kiện để kiểm tra.

| Dữ liệu                                                | Thời gian lưu                                               |
| ------------------------------------------------------ | ----------------------------------------------------------- |
| Sự kiện Audit đã được xác nhận đúng mã                 | Xóa ngay khỏi `audit_outbox`, giữ nhật ký tại Audit         |
| Sự kiện Audit đang thử lại                             | Đến khi xử lý xong                                          |
| Sự kiện Audit lỗi vĩnh viễn                            | Đến khi xử lý thủ công                                      |
| Email đã gửi, bị hủy hoặc dừng vì liên kết hết hạn     | 7 ngày                                                      |
| Email gửi thất bại, kể cả quá 15 phút chưa bắt đầu gửi | 30 ngày                                                     |
| Trạng thái lời mời mới nhất                            | Lưu độc lập với `email_outbox` khi tài khoản chưa kích hoạt |

Loại bỏ token và liên kết kích hoạt ngay khi không còn cần cho việc gửi. Ghi log có cấu trúc cho từng lần thất bại, cảnh báo khi email hết lượt thử hoặc Audit thất bại 10 lần liên tiếp. Giai đoạn này dùng log và chức năng gửi lại lời mời tại danh sách tài khoản hiện có, chưa thêm màn hình quản lý Outbox riêng.

### Thử lại khi lỗi tạm thời

Mỗi thao tác chỉ có một tầng tự thử lại. Các giới hạn dưới đây không tính lần gọi đầu tiên. Dừng khi hết thời gian còn lại của yêu cầu.

| Thao tác                                                                             | Số lần thử lại tối đa |
| ------------------------------------------------------------------------------------ | --------------------: |
| Frontend gọi API đọc thông thường                                                    |                     1 |
| BFF gọi gRPC đọc khi Frontend không thử lại                                          |                     1 |
| Service tra cứu service khác, kể cả tra ảnh hoặc nhân viên phụ trách                 |                     2 |
| Media tra ảnh Cloudinary hoặc xác nhận lại cùng `mediaId`                            |                     2 |
| Tạo phiếu tư vấn, hành trình, lịch khởi hành hoặc trang nội dung có khóa chống trùng |                     1 |
| Đăng nhập, xoay refresh token, ghi dữ liệu chưa có khóa chống trùng                  |                     0 |

### Chống tạo trùng

Áp dụng khóa chống trùng trong 24 giờ cho thao tác tạo phiếu tư vấn từ trang công khai và dashboard, tạo hành trình, lịch khởi hành và trang nội dung.

Khi mất kết nối, hết thời gian chờ hoặc gặp lỗi dịch vụ tạm thời, tự thử lại tối đa một lần với cùng khóa và dữ liệu. Nếu vẫn thất bại, giữ dữ liệu trên biểu mẫu đang mở và giữ khóa để người dùng chủ động thử lại.

- Khi chưa rõ kết quả, giữ khóa trong `sessionStorage` của tab hiện tại. Không lưu thông tin cá nhân hay nội dung biểu mẫu vào đó. Sau khi tải lại cùng tab, có thể dùng lại khóa khi gửi lại cùng nội dung. Khóa không tự khôi phục biểu mẫu.
- Khi nhận kết quả thành công, người dùng chủ động tạo yêu cầu mới hoặc khóa hết hạn, xóa khóa cũ ở trình duyệt. Dùng khóa mới khi người dùng thay đổi dữ liệu để tạo yêu cầu mới.
- Khi đăng xuất hoặc đổi tài khoản, xóa các khóa quản trị tương ứng. Việc xóa khóa ở trình duyệt không rút ngắn thời hạn chống trùng trên máy chủ.

| Yêu cầu nhận lại                   | Kết quả                |
| ---------------------------------- | ---------------------- |
| Cùng khóa và nội dung, đã hoàn tất | Trả kết quả đã lưu     |
| Cùng khóa và nội dung, đang xử lý  | Thông báo đang xử lý   |
| Cùng khóa nhưng khác nội dung      | Trả lỗi `409 Conflict` |
| Khác khóa hoặc khóa đã hết hạn     | Xử lý như thao tác mới |

### Giới hạn gửi tư vấn công khai

BFF vẫn áp dụng giới hạn chống spam chung. Kiểm tra yêu cầu dùng lại khóa trước khi áp dụng thời gian chờ 5 phút theo IP cho phiếu mới.

- Đã lưu phiếu thì giữ thời gian chờ đối với yêu cầu mới. Cùng khóa và nội dung được nhận lại kết quả ngay.
- Nếu xác định chắc chắn phiếu chưa được lưu, giải phóng thời gian chờ của lần gửi đó để khách thử lại ngay.
- Nếu mất phản hồi và chưa xác định được kết quả, cho phép thử lại cùng khóa. Nếu yêu cầu còn đang xử lý, thông báo cho khách và không tạo thêm phiếu.

## Quyết định triển khai

### Phân công xử lý và lưu dữ liệu

| Thành phần          | Trách nhiệm                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity            | Ghi yêu cầu vào Email Outbox, quản lý hiệu lực liên kết và lưu trạng thái lời mời mới nhất độc lập với lịch dọn thư. Dùng hai collection MongoDB riêng cho email và nhật ký.             |
| Thư viện dùng chung | Tái sử dụng cơ chế của Audit Outbox để lập lịch, nhận khóa có thời hạn, điều chỉnh thời gian chờ và xử lý lỗi. Mỗi loại outbox áp dụng chính sách riêng.                                 |
| Notification        | Chuyển đúng nội dung và khóa của lượt gửi tới Resend. Trả kết quả tiếp nhận hoặc lỗi để Identity quyết định có thử lại hay không.                                                        |
| Audit               | Nhận lại cùng mã sự kiện và cùng nội dung mà chỉ ghi một lần. Từ chối khi mã đã tồn tại nhưng nội dung khác.                                                                             |
| Booking và Identity | Ghi khóa chống trùng, kết quả và dữ liệu tạo mới trong cùng giao dịch. Booking dùng PostgreSQL cho phiếu tư vấn, hành trình và lịch khởi hành. Identity dùng MongoDB cho trang nội dung. |
| Next và BFF         | Chuyển khóa chống trùng đến service sở hữu nghiệp vụ. BFF tiếp tục dùng Redis để giới hạn lượt gọi.                                                                                      |
| Media               | Khi xác nhận lại, trả ảnh đã sẵn sàng hoặc tra cứu lại ảnh từ Cloudinary trong thời gian cho phép, dùng cùng mã ảnh.                                                                     |
| Giao diện           | Giữ khóa theo thao tác và tab, giữ dữ liệu trên biểu mẫu đang mở khi lỗi, cập nhật danh sách tài khoản bằng TanStack Query theo trạng thái lời mời.                                      |

### Quyền và contract liên quan

- Giữ quyền xem và gửi lại lời mời theo từng loại tài khoản. Trạng thái gửi thư độc lập với trạng thái kích hoạt tài khoản. Kết quả tạo và gửi lại lời mời cùng danh sách tài khoản cần dùng thống nhất các trạng thái `pending`, `sent`, `failed` thay cho cặp `sent`, `unconfirmed` hiện tại.
- Với API quản trị, xác định phạm vi chống trùng bằng người dùng đã xác thực, nghiệp vụ và khóa. Kiểm tra [quyền hiện hành theo phiên](../flows/auth-rbac.md) trước khi trả kết quả đã lưu. Người khác dùng cùng khóa không được nhận kết quả của người tạo.
- Với API công khai, dùng khóa ngẫu nhiên khó đoán gắn với nghiệp vụ và đối chiếu nội dung trước khi trả kết quả. IP chỉ phục vụ giới hạn lượt gọi.
- Khi gửi lại cùng thao tác, các tầng HTTP và gRPC phải chuyển nguyên khóa chống trùng. Khóa này nhận diện thao tác tạo mới, độc lập với mã dùng để theo dõi từng lần gọi trong log.

## Kiểm chứng

Kiểm tra kết quả người dùng và hệ thống bên ngoài có thể quan sát được. Ưu tiên phản hồi API, trạng thái hiển thị, số bản ghi nghiệp vụ đọc lại được, nội dung thư được tiếp nhận và số lần gọi ra ngoài. Tránh ràng buộc kiểm thử vào tên hàm, thứ tự gọi hàm nội bộ hoặc cách tổ chức thư viện.

1. **HTTP của BFF là điểm kiểm thử chính.** Dùng mẫu kiểm thử HTTP qua gRPC của Identity, kiểm thử quyền Media và kiểm thử HTTP của Nội dung website. Gửi yêu cầu công khai và quản trị qua BFF đến Identity, Booking hoặc Media. Mô phỏng mất phản hồi sau khi lưu, gửi đồng thời cùng khóa, đổi nội dung, đổi người dùng và hết quyền. Đối chiếu phản hồi với kết quả đọc lại, bao gồm thời gian chờ 5 phút của phiếu tư vấn và trường hợp xác nhận lại cùng ảnh.
2. **Kiểm thử tích hợp Outbox và giao dịch.** Dùng MongoDB và PostgreSQL để kiểm tra hủy giao dịch, khởi động lại và tranh chấp giữa nhiều tiến trình. Mô phỏng phía nhận của Notification, Audit và Cloudinary để tái hiện lỗi tạm thời, lỗi vĩnh viễn và phản hồi muộn. Dùng đồng hồ kiểm thử như trong luồng mời tài khoản để kiểm tra thời hạn, số lượt gửi và lịch dọn dữ liệu. Đối chiếu với các kiểm thử hiện có về nhận trùng sự kiện Audit và xác nhận đồng thời cùng ảnh của Media.
3. **Kiểm thử giao diện.** Trên danh sách tài khoản nội bộ và khách hàng, theo dõi trạng thái, quyền gửi lại và số request khi đổi trang, lọc hoặc chuyển tab. Với biểu mẫu tạo mới, ngắt phản hồi, thử lại, tải lại cùng tab, đăng xuất và đổi tài khoản. Dùng các kiểm thử phiên đăng nhập qua Next và thử lại khi lưu bản nháp hành trình làm mẫu cho việc mô phỏng phiên và lỗi mạng. Kiểm tra trực tiếp hành vi của tab và dữ liệu còn lại trong trình duyệt.

## Tiêu chí nghiệm thu

### Email và giao diện tài khoản

- [x] Khi Identity khởi động lại sau khi lưu tài khoản, yêu cầu gửi lời mời và sự kiện nhật ký vẫn được xử lý. Nếu giao dịch bị hủy, cả ba bản ghi đều không được tạo.
- [x] Thư chưa bắt đầu gửi sau hơn 15 phút chuyển sang thất bại. Thư gặp lỗi tạm thời được thử tối đa 6 lần với cùng liên kết và khóa. Lỗi vĩnh viễn dừng ngay.
- [x] Với cả bốn loại email, liên kết hết hạn sau 30 phút kể từ lượt gửi đầu tiên. Không gửi lại khi chưa đủ 60 giây hoặc khi yêu cầu vẫn `pending` dù đã đủ 60 giây.
- [x] Khi chấp nhận gửi lại, liên kết cũ bị từ chối ngay. Phản hồi muộn của lần gửi trước không thay đổi trạng thái của lời mời mới.
- [x] Khi tài khoản đã kích hoạt, bị khóa, bị xóa hoặc đã đổi mật khẩu, lượt thử tiếp theo bỏ qua thư tương ứng không còn hợp lệ. Thư bị thay thế hoặc hết hạn không được gửi tiếp.
- [x] Danh sách tài khoản phản ánh trạng thái lời mời mới nhất và ẩn trạng thái khi đã kích hoạt. Luồng công khai vẫn dùng thông báo chung.
- [x] Khi nhiều lời mời đang chờ trên cùng trang, mỗi chu kỳ 5 giây chỉ gọi một API danh sách. Chuyển sang tab khác thì tạm dừng. Khi quay lại chỉ tiếp tục nếu trang đang xem còn lời mời chờ gửi.

### Vận hành Outbox

- [x] Khi Audit tạm dừng, sự kiện vẫn được giữ sau cảnh báo lần thứ 10. Khi Audit hoạt động lại, cùng sự kiện chỉ tạo một bản ghi nhật ký. Sự kiện lỗi vĩnh viễn được giữ để kiểm tra.
- [x] Khi tiến trình giữ khóa dừng, tiến trình khác tiếp quản sau khi khóa hết hạn. Một phản hồi muộn từ tiến trình cũ không làm thay đổi trạng thái đã ghi bởi tiến trình mới.
- [x] Thư đã gửi, bị hủy hoặc dừng vì liên kết hết hạn được dọn sau 7 ngày. Thư gửi thất bại, bao gồm trường hợp quá 15 phút chưa bắt đầu gửi, được dọn sau 30 ngày.
- [x] Khi dọn Outbox theo thời hạn, nhật ký đã nhận tại Audit và trạng thái lời mời mới nhất của tài khoản chưa kích hoạt vẫn tra cứu được. Email đã kết thúc xử lý không còn chứa token hoặc liên kết kích hoạt.
- [x] Mỗi lần gửi thất bại có log tương ứng. Email hết lượt thử và Audit thất bại 10 lần liên tiếp đều có cảnh báo.

### Thử lại và chống tạo trùng

- [x] Các lệnh đọc và xác nhận ảnh không vượt số lần thử hoặc thời hạn chung khi nhiều tầng cùng tham gia. Xác nhận lại dùng cùng ảnh đã tải lên.
- [x] Với cả bốn nghiệp vụ tạo mới, khi mất phản hồi sau khi đã lưu, gửi lại cùng khóa và dữ liệu trong 24 giờ trả kết quả cũ. Khi khóa hết hạn, xử lý như thao tác mới.
- [x] Hai yêu cầu đồng thời cùng phạm vi, khóa và dữ liệu chỉ tạo một bản ghi nghiệp vụ. Đổi dữ liệu khi dùng lại khóa còn hiệu lực trả lỗi 409.
- [x] Người dùng khác không thể nhận kết quả quản trị đã lưu bằng cùng khóa. Khi phiên không còn quyền, hệ thống từ chối trả kết quả. Phiếu công khai chỉ được nhận diện khi khóa, nghiệp vụ và nội dung khớp.
- [x] Khi giao dịch tạo mới bị hủy, không có kết quả thành công gắn với khóa. Khi đã lưu nhưng mất phản hồi, lần thử lại tự động dùng đúng khóa và dữ liệu cũ.
- [x] Sau một lần tự thử lại vẫn lỗi, biểu mẫu giữ dữ liệu và khóa cho lần thử thủ công. Yêu cầu mới với dữ liệu đã sửa dùng khóa mới.
- [x] Tải lại cùng tab sau khi mất phản hồi vẫn dùng được khóa cũ khi gửi lại cùng nội dung. `sessionStorage` không chứa thông tin cá nhân hay dữ liệu biểu mẫu của thao tác đó.
- [x] Khóa ở trình duyệt được xóa khi thành công, hết hạn hoặc bắt đầu yêu cầu mới. Đăng xuất và đổi tài khoản đều xóa khóa quản trị tương ứng.
- [x] Khách được thử lại ngay nếu chắc chắn phiếu chưa lưu. Nếu chưa rõ kết quả thì được thử lại cùng khóa. Sau khi đã lưu, yêu cầu mới vẫn chịu giới hạn 5 phút và giới hạn chống spam chung.
- [x] Trong 5 phút giới hạn gửi mới, khách gửi lại cùng khóa và nội dung của phiếu đã lưu sẽ nhận kết quả cũ. Nếu phiếu còn đang xử lý, khách nhận thông báo đang xử lý.

## Ngoài phạm vi

- Tách ứng dụng chạy nền, bổ sung hệ thống hàng đợi hoặc xây dựng màn hình quản lý Outbox riêng.
- Dùng WebSocket hoặc SSE để cập nhật trạng thái gửi thư.
- Tự động gửi lại mọi lệnh ghi, tự tải lại tệp ảnh hoặc lưu nội dung biểu mẫu sau khi tải lại tab.
- Quy trình đặt tour, thanh toán, hoàn tiền và Saga.

## Ghi chú

- [Thuật ngữ email tài khoản](../GLOSSARY.md#email-tài-khoản) phân biệt một yêu cầu gửi với các lần thử tự động. **Đã gửi** xác nhận nhà cung cấp tiếp nhận thư, chưa đảm bảo thư đã đến hộp thư người nhận.
- [ADR 0003](../adr/0003-account-email-outbox.md) ghi lý do Identity lưu yêu cầu gửi email trước khi phản hồi. [ADR 0004](../adr/0004-request-retries-and-idempotency.md) giải thích phạm vi khóa và việc giới hạn thử lại ở một tầng.
