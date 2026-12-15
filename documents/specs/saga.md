# Khung điều phối Saga dùng chung

**Status:** resolved

## Mục tiêu và phạm vi

### Vấn đề

Khi xây dựng một quy trình qua nhiều service, lập trình viên cần biết bước nào đã hoàn tất, bước nào còn chờ kết quả và khi nào có thể bù trừ an toàn. Cơ chế thử lại và Outbox hiện có giúp chuyển từng yêu cầu, nhưng chưa lưu tiến độ và quyết định tiếp theo của cả quy trình.

Ví dụ, một service đã giữ chỗ và gửi yêu cầu thanh toán thì dừng đột ngột. Khi khởi động lại, gửi yêu cầu mới có nguy cơ thu tiền hai lần. Nhả chỗ ngay cũng có thể sai nếu khách đã trả tiền. Nếu mỗi nhóm tự giải quyết tình huống này, các quy trình dễ xử lý cùng một sự cố theo những cách khác nhau.

### Giải pháp

Service sở hữu quy trình dùng `@common/saga-orchestration` để khai báo các bước, cách xác minh kết quả và hành động bù trừ. Thư viện lưu tiến độ, điều phối bước tiếp theo và phục hồi khi service khởi động lại. Khi chưa đủ căn cứ để tiếp tục hoặc bù, thư viện giữ trạng thái để người vận hành đối soát.

Bản đầu cung cấp thư viện, hướng dẫn tích hợp và ví dụ kiểm thử mô phỏng giữ chỗ và thanh toán. Mỗi service chủ động chọn PostgreSQL hoặc MongoDB và chỉ bật xử lý nền khi cần dùng Saga.

### Câu chuyện người dùng

1. Là lập trình viên backend, tôi muốn chạy được ví dụ theo hướng dẫn để hiểu cách thêm một quy trình mà không phải sửa bộ điều phối.
2. Là lập trình viên phụ trách một service, tôi muốn chủ động đăng ký Saga để những service chưa sử dụng vẫn khởi động như hiện tại.
3. Là lập trình viên backend, tôi muốn chọn PostgreSQL hoặc MongoDB qua cùng giao diện để dùng cơ sở dữ liệu sẵn có của service.
4. Là lập trình viên nghiệp vụ, tôi muốn khai báo các bước tuần tự bằng TypeScript với đầu vào và kết quả có kiểu rõ ràng để phát hiện sớm dữ liệu không phù hợp giữa các bước.
5. Là lập trình viên nghiệp vụ, tôi muốn bỏ qua bước theo điều kiện để xử lý các trường hợp khác nhau trong cùng quy trình.
6. Là lập trình viên nghiệp vụ, tôi muốn khai báo cách bù cho từng bước để đảo ngược đúng những thay đổi đã thực hiện khi quy trình thất bại.
7. Là lập trình viên tích hợp, tôi muốn tạo Saga trong cùng giao dịch với dữ liệu nghiệp vụ để khi giao dịch bị hủy, lệnh bên ngoài cũng không được phát.
8. Là bên gọi, tôi muốn nhận lại cùng lần chạy khi gửi lại yêu cầu bị mất phản hồi để tránh khởi tạo trùng.
9. Là bên gọi, tôi muốn được báo xung đột khi dùng lại khóa với dữ liệu khác để tránh nhận nhầm kết quả.
10. Là lập trình viên tích hợp, tôi muốn mỗi lệnh thực hiện và mỗi lệnh bù có khóa riêng ổn định để bên nhận nhận ra các lần gửi lại.
11. Là lập trình viên tích hợp, tôi muốn kết hợp bước trả kết quả ngay với bước chờ tín hiệu có thời hạn để hỗ trợ các hệ thống xử lý bất đồng bộ.
12. Là lập trình viên tích hợp, tôi muốn giữ tín hiệu đến ngay sau khi phát lệnh để phản hồi nhanh không bị mất trong lúc ghi trạng thái chờ.
13. Là lập trình viên tích hợp, tôi muốn từ chối tín hiệu sai bước và bỏ qua bản trùng để chỉ kết quả phù hợp mới làm quy trình tiến lên.
14. Là lập trình viên nghiệp vụ, tôi muốn giới hạn số lần thử và thời hạn của từng bước để tự phục hồi sau lỗi tạm thời mà không lặp lệnh thiếu an toàn.
15. Là người vận hành, tôi muốn quy trình tiếp tục từ tiến độ đã lưu sau khi khởi động lại để tránh thực hiện lại bước đã hoàn tất hoặc kéo dài thời hạn chờ.
16. Là người vận hành, tôi muốn kết quả từ worker đã mất quyền xử lý bị loại bỏ để tiến độ mới không bị ghi đè khi chạy nhiều bản service.
17. Là người triển khai phiên bản mới, tôi muốn các lần chạy cũ tiếp tục theo định nghĩa ban đầu để thay đổi thứ tự bước không làm sai quy trình đang xử lý.
18. Là người vận hành, tôi muốn biết bước nào chưa rõ kết quả và các lần thử trước đó để đối chiếu với bên nhận trước khi quyết định tiếp tục hay bù.
19. Là người vận hành, tôi muốn tra lại tín hiệu đến muộn hoặc mâu thuẫn để điều tra sự cố mà vẫn giữ nguyên kết quả đã ghi.
20. Là người vận hành, tôi muốn xác nhận kết quả sau đối soát để quy trình tiếp tục đúng hướng mà không phải sửa trực tiếp dữ liệu.
21. Là người vận hành, tôi muốn thử lại từ bước bù bị lỗi để giữ nguyên các hành động bù đã hoàn tất.
22. Là người phụ trách kiểm tra vận hành, tôi muốn biết ai đã can thiệp, vào thời điểm nào và vì sao để truy lại quyết định xử lý.
23. Là người vận hành, tôi muốn tìm log theo mã Saga và bước để chẩn đoán lỗi mà không làm lộ nội dung nghiệp vụ.
24. Là người quản lý dữ liệu, tôi muốn cấu hình thời hạn giữ lịch sử và khóa chống trùng để dọn dữ liệu đã kết thúc mà vẫn giữ được các trường hợp đang xử lý.

## Hành vi mong muốn

### Khai báo và thực hiện

- Theo ADR 0005, service sở hữu quy trình khai báo một danh sách bước TypeScript có kiểu dữ liệu rõ ràng. Các bước chạy tuần tự, có thể bỏ qua theo điều kiện.
- Mỗi lần chạy gắn với phiên bản định nghĩa ban đầu. Khi triển khai phiên bản mới, các lần chạy cũ tiếp tục dùng phiên bản đã lưu.
- Mỗi bước khai báo thời hạn và cách xử lý khi chưa rõ kết quả. Bước có thể trả kết quả ngay hoặc chờ tín hiệu bên ngoài. Khi chờ, worker nhường quyền xử lý, không giữ giao dịch mở.
- Service có thể lưu tiến độ trong PostgreSQL hoặc MongoDB qua cùng giao diện. Khi service khởi động lại, thư viện tự phục hồi công việc còn dang dở, giữ nguyên cả thời hạn chờ và tiến độ bù trừ.
- Có thể tạo Saga trong cùng giao dịch cục bộ với dữ liệu nghiệp vụ. Worker chỉ nhìn thấy công việc sau khi giao dịch hoàn tất thành công. Khi nhiều tiến trình cùng nhận việc, chỉ tiến trình còn quyền xử lý được ghi kết quả.

### Chống trùng và phục hồi

- Service xác định phạm vi khóa theo nghiệp vụ và chủ thể. Khởi tạo lại với cùng khóa và cùng dữ liệu trong cùng phạm vi trả về lần chạy cũ. Cùng khóa nhưng dữ liệu khác là xung đột.
- Mỗi bước có khóa thực hiện và khóa bù trừ riêng. Mỗi khóa giữ nguyên qua các lần thử lại và khởi động lại. Đối chiếu tín hiệu theo lần chạy và bước trước khi xử lý. Tín hiệu trùng không làm bước chạy thêm lần nữa.
- Theo ADR 0004, chỉ một tầng tự thử lại. Với lỗi tạm thời, mặc định tối đa 3 lần tính cả lần đầu, khoảng chờ tăng dần và giới hạn có thể cấu hình theo bước. Áp dụng cho cả bước tiến và bước bù. Chỉ tự thử lại khi thao tác an toàn và còn thời hạn.
- Nếu bên nhận có thể đã thực hiện lệnh trước khi worker dừng, áp dụng quy tắc chưa rõ kết quả. Khóa của thư viện chỉ giúp tránh tác động lặp khi bên nhận cũng bảo đảm chống trùng trong suốt khoảng thời gian gửi lại.

| Kết quả quan sát được                                             | Cách xử lý                                                                                                      |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Đã xác nhận thất bại, không còn được thử lại                      | Dừng các bước tiếp theo. Chỉ thực hiện hành động bù đã khai báo cho các bước thành công, theo thứ tự ngược.     |
| Hết hạn hoặc mất phản hồi, chưa rõ bên nhận đã thực hiện hay chưa | Tra cứu kết quả hoặc gửi lại với cùng khóa nếu bên nhận bảo đảm chống trùng. Nếu vẫn chưa rõ, dừng để đối soát. |
| Bù trừ hết lượt thử mà chưa thành công                            | Giữ tiến độ và dừng tại bước cần can thiệp.                                                                     |

Ví dụ, nếu bên thanh toán đã thu tiền nhưng phản hồi bị mất, hết hạn chờ không đủ để kết luận thanh toán thất bại. Quy trình mẫu phải giữ nguyên chỗ trong lúc đối soát.

### Nhận tín hiệu và xử lý ngoại lệ

| Tín hiệu                                                 | Kết quả                                                                      |
| -------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Sai lần chạy, sai bước hoặc bước chưa phát lệnh          | Từ chối, giữ nguyên tiến độ.                                                 |
| Đúng lệnh đã phát, đến trước khi ghi xong trạng thái chờ | Lưu bền vững để bước tương ứng nhận kết quả khi sẵn sàng.                    |
| Đúng bước đang chờ và còn hạn                            | Áp dụng kết quả một lần, kể cả khi nhiều worker xử lý đồng thời.             |
| Trùng tín hiệu và nội dung                               | Bỏ qua bản lặp.                                                              |
| Đến muộn hoặc mâu thuẫn với kết quả đã ghi               | Lưu dấu vết để đối soát, không tự đảo kết quả hoặc mở lại quy trình đã dừng. |

Khi cần đối soát, người xử lý có thể xác nhận kết quả thực tế để tiếp tục hoặc bù theo quy tắc của bước. Khi một hành động bù đã xác nhận thất bại, có thể yêu cầu thử lại từ đúng bước đó. Ghi người thực hiện, thời điểm và lý do cho mỗi can thiệp. Từ chối thao tác nếu trạng thái đã thay đổi và không còn phù hợp.

### Theo dõi và lưu trữ

Chỉ lưu dữ liệu cần thiết để phục hồi, chống trùng và đối soát. Log chứa mã Saga, bước và trạng thái xử lý, không ghi nội dung đầu vào hay kết quả nghiệp vụ. Mặc định giữ lịch sử và khóa chống trùng 30 ngày kể từ khi quy trình kết thúc, có thể cấu hình. Không tự dọn quy trình còn dang dở hoặc chờ can thiệp.

## Quyết định triển khai

### Trách nhiệm của từng thành phần

| Thành phần                        | Trách nhiệm                                                                                                                                                                  |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Service sở hữu quy trình          | Đăng ký định nghĩa theo tên và phiên bản, khai báo điều kiện, thời hạn, lệnh thực hiện, cách xác minh kết quả và hành động bù. Giữ các phiên bản còn lần chạy chưa kết thúc. |
| Lõi TypeScript của `@common/saga-orchestration` | Điều phối bước tiến và bước bù, đối chiếu tín hiệu, áp dụng chính sách thử lại và quyết định khi nào cần can thiệp.                                                          |
| Module NestJS                     | Kết nối định nghĩa quy trình với kho lưu trữ được chọn. Service chủ động bật worker và quản lý vòng đời của worker cùng ứng dụng.                                            |
| Worker                            | Nhận công việc đến hạn, phục hồi sau gián đoạn và ghi kết quả khi còn quyền xử lý. Không giữ giao dịch cơ sở dữ liệu trong lúc chờ phản hồi bên ngoài.                       |
| Kho PostgreSQL và MongoDB         | Cùng hỗ trợ giao dịch cục bộ, kiểm soát cập nhật đồng thời, lưu tiến độ, tín hiệu, khóa chống trùng, lịch sử can thiệp và dọn dữ liệu đến hạn.                               |

Hướng dẫn tích hợp kèm mẫu tạo bảng PostgreSQL, collection MongoDB và các chỉ mục cần thiết. Service chọn mẫu tương ứng khi tích hợp. Việc dùng thư viện không tự thay đổi cơ sở dữ liệu của ứng dụng hiện tại.

### Quyền và contract liên quan

Service gọi thư viện qua giao diện nội bộ. Service kiểm tra quyền của bên gọi và xác thực nguồn tín hiệu trước khi chuyển dữ liệu cho thư viện. Giữ nguyên quyền, HTTP và gRPC hiện có.

| Thao tác              | Dữ liệu và kết quả quan sát được                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bắt đầu               | Nhận quy trình, phạm vi, khóa chống trùng và đầu vào. Có thể tham gia giao dịch cục bộ của bên gọi. Trả mã lần chạy mới, lần chạy đã có hoặc báo xung đột. |
| Nhận tín hiệu         | Đối chiếu lần chạy, bước, định danh tín hiệu và kết quả theo quy tắc nhận tín hiệu.                                                                        |
| Xem tiến độ           | Cho biết phiên bản, trạng thái, bước đang xử lý, số lần thử, thời hạn chờ và nguyên nhân cần can thiệp nếu có.                                             |
| Xác nhận sau đối soát | Nhận kết quả đã xác minh, người thực hiện và lý do. Chỉ tiếp tục hoặc bù khi bước vẫn đang cần đối soát.                                                   |
| Thử lại bước bù       | Nhận bước bù bị lỗi, người thực hiện và lý do. Chỉ tiếp tục từ bước còn lỗi của lần chạy đó.                                                               |

## Kiểm chứng

Kiểm thử qua **một điểm vào chung là giao diện mà service sử dụng trên `@common/saga-orchestration`**. Khởi tạo module NestJS trong môi trường kiểm thử, đăng ký quy trình mẫu và chạy cùng bộ kịch bản lần lượt với PostgreSQL thật và MongoDB thật có hỗ trợ giao dịch. Qua giao diện này, kiểm chứng cả bộ điều phối, worker và hai kho lưu trữ.

Một kiểm thử đạt yêu cầu khi chứng minh được kết quả bên gọi quan sát được qua mã lần chạy, tiến độ, lệnh bên nhận đã thực hiện, lịch sử can thiệp hoặc log. Không phụ thuộc tên hàm nội bộ, thứ tự câu truy vấn hay cách chia bảng và collection.

1. **Quy trình mẫu.** Mô phỏng bên giữ chỗ và thanh toán. Cho bên nhận trả kết quả ngay, chờ tín hiệu, từ chối hoặc thực hiện thành công rồi làm mất phản hồi. Phân biệt số lần nhận lệnh với số lần thật sự thay đổi dữ liệu.
2. **Giao dịch và phục hồi.** Chủ động hủy giao dịch, khởi động lại worker trên cùng kho và cho hai worker cạnh tranh. Kiểm tra việc tiếp tục đúng bước, đúng phiên bản và đúng thời hạn. Tham khảo kiểm thử tạo hành trình của Booking về gửi trùng và hủy giao dịch, cùng kiểm thử Audit Outbox về worker cũ xác nhận muộn.
3. **Thời gian và tín hiệu.** Điều khiển đồng hồ như kiểm thử lời mời tài khoản để quan sát lịch thử lại, thời hạn chờ và mốc dọn lịch sử. Dùng tình huống mất phản hồi sau khi bên nhận đã xử lý trong kiểm thử Email Outbox để kiểm chứng khóa ổn định khi khởi động lại.
4. **Can thiệp.** Gửi tín hiệu sai, trùng, muộn hoặc mâu thuẫn. Xác nhận kết quả sau đối soát và thử lại bước bù qua giao diện nội bộ. Đối chiếu tiến độ, dấu vết can thiệp và nội dung log sau mỗi thao tác.

## Tiêu chí nghiệm thu

- [x] Dựa trên hướng dẫn, lập trình viên có thể khai báo và chạy một quy trình mẫu trong kiểm thử mà không sửa bộ điều phối hoặc gọi dịch vụ bên ngoài.
- [x] Khi một bước trả kết quả ngay và bước sau cần chờ tín hiệu, quy trình chỉ tiếp tục theo kết quả hoặc chính sách hết hạn của bước đang chờ.
- [x] Khi dừng rồi khởi động lại trong lúc chờ, hệ thống vẫn nhận đúng tín hiệu và giữ thời hạn ban đầu, không thực hiện lại bước đã ghi nhận thành công.
- [x] Cả PostgreSQL và MongoDB đều vượt qua cùng bộ kiểm thử về giao dịch, lưu tiến độ, phục hồi và chống trùng. Giao dịch bị hủy không để lại Saga hoặc phát lệnh. Giao dịch thành công cho phép worker nhận việc.
- [x] Khi nhiều worker cạnh tranh hoặc worker cũ trả kết quả sau khi mất quyền xử lý, chỉ một kết quả hợp lệ được ghi nhận.
- [x] Hai yêu cầu đồng thời cùng khóa và dữ liệu chỉ tạo một lần chạy. Thay đổi dữ liệu với cùng khóa trả xung đột. Gửi lại cùng tín hiệu không tạo thêm lần thực hiện.
- [x] Khi triển khai phiên bản mới trong lúc một quy trình đang chờ, tín hiệu của lần chạy cũ vẫn đi tới đúng bước ở phiên bản cũ.
- [x] Khi một bước bị từ chối sau nhiều bước thành công, các hành động bù chạy theo thứ tự ngược. Bước bị bỏ qua hoặc chưa thực hiện không được bù. Khởi động lại trong lúc bù không lặp lại phần đã ghi nhận xong.
- [x] Khi mất phản hồi sau khi bên nhận đã ghi thành công, việc tra cứu hoặc gửi lại với khóa cũ không tạo tác động thứ hai. Nếu chưa xác định được kết quả, quy trình không tự bù.
- [x] Khi bù trừ đến giới hạn, thư viện dừng tự thử lại và xác định được bước cần can thiệp.
- [x] Lỗi tạm thời có thể thử lại an toàn được thử tối đa 3 lần theo mặc định, với khoảng chờ tăng dần. Thay đổi giới hạn theo bước có hiệu lực. Thao tác chưa bảo đảm an toàn không tự chạy lại.
- [x] Tín hiệu đến sớm sau khi phát lệnh vẫn được xử lý đúng một lần sau khởi động lại. Tín hiệu sai bị từ chối. Tín hiệu muộn hoặc mâu thuẫn để lại dấu vết và không tự thay đổi kết quả.
- [x] Xác nhận kết quả sau đối soát hoặc thử lại bước bù ghi nhận người thực hiện và lý do. Gửi lặp yêu cầu khi trạng thái đã thay đổi không làm chạy lại bước đã hoàn tất.
- [x] Dọn lịch sử và khóa theo thời hạn mặc định hoặc cấu hình riêng vẫn giữ quy trình đang chạy và chờ can thiệp. Log kiểm thử không chứa nội dung nghiệp vụ.
- [x] Khi chưa đăng ký module, các app hiện có không khởi động worker Saga và không tạo bảng, collection hay chỉ mục Saga.

## Ngoài phạm vi

- Áp dụng Saga cho luồng hiện tại, thay đổi Audit Outbox hoặc Email Outbox, bật worker hay chạy migration trong ứng dụng hiện có.
- Triển khai đặt tour, giữ chỗ, thanh toán hay hoàn tiền thật. Ví dụ kiểm thử chỉ mô phỏng các bên tham gia.
- Tách service điều phối trung tâm, tích hợp Kafka hoặc cổng thanh toán.
- Chạy bước song song, lồng Saga hoặc định nghĩa quy trình bằng JSON.
- Thêm giao diện, endpoint quản trị hoặc chức năng hủy tùy ý.

## Ghi chú

ADR 0005 ghi nhận lựa chọn điều phối tại service sở hữu quy trình. ADR 0004 quy định trách nhiệm thử lại và chống trùng. Thời hạn lưu khóa của Saga không làm thay đổi thời hạn của các thao tác tạo mới hiện có.

### Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi mở cho phạm vi bản đầu. Mỗi quy trình nghiệp vụ thực tế sẽ xác định hành động bù và nguồn đối soát của từng bước khi tích hợp.
