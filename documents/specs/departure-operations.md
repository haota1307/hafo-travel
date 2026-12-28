# Điều hành chuyến

Status: ready-for-agent

## Mục tiêu và phạm vi

### Vấn đề

Nhân viên đang theo dõi hành khách theo từng đơn. Trước giờ đi, họ cần biết cả chuyến có bao nhiêu người, ai còn thiếu thông tin, ai đã được báo giờ hẹn và ai thực sự có mặt. Nội dung giới thiệu hành trình có thể khác với điểm hẹn của từng chuyến.

Khi phải hủy chuyến, nhân viên cần biết từng khách chọn gì và còn bao nhiêu tiền phải trả. Sau khi đoàn về, họ cần phân biệt việc đã kết thúc hành trình với việc còn phải thu, chi hoặc giải quyết phản ánh.

### Giải pháp

Mỗi chuyến trong [Lịch khởi hành](tours-and-departures.md) có một màn hình điều hành. Nhân viên chuẩn bị [danh sách đoàn](../GLOSSARY.md#điều-hành-chuyến), thông báo cho người đặt tour, điểm danh trên điện thoại và chốt đoàn khi khởi hành. Khách xem thông tin tập trung của chuyến trong chi tiết đơn của mình.

Đổi tên **Điều hành khởi hành** thành **Điều hành chuyến**. Giữ Lịch khởi hành để quản lý lịch, giá, sức chứa và mở bán. Theo [quyết định tách trạng thái điều hành và tiến độ xử lý](../adr/0012-departure-operation-status.md), nhân viên theo dõi từng đơn khi hủy và bàn giao từng việc khi đoàn về.

### Nhu cầu người dùng

#### Chuẩn bị chuyến

1. Là nhân viên điều hành, tôi muốn mở đúng chuyến từ Lịch khởi hành để tiếp tục công việc mà không phải tìm lại.
2. Là nhân viên điều hành, tôi muốn lọc chuyến theo ngày, trạng thái và người phụ trách để biết việc cần làm hôm nay.
3. Là quản lý, tôi muốn giao hoặc đổi nhân viên phụ trách chính để bàn giao chuyến mà đồng nghiệp có quyền vẫn hỗ trợ được.
4. Là quản lý, tôi muốn mở danh sách cần xử lý từ hai chỉ số trên Tổng quan để ưu tiên những chuyến trong bảy ngày tới.
5. Là nhân viên điều hành, tôi muốn thấy từng chỗ đã xác nhận, kể cả chỗ chưa có tên, để biết đoàn thực tế cần chuẩn bị cho bao nhiêu người.
6. Là nhân viên điều hành, tôi muốn nhóm khách theo mã đơn và lọc thông tin còn thiếu để liên hệ đúng người đại diện.
7. Là nhân viên điều hành, tôi muốn bổ sung hành khách ngay tại chuyến để đồng nghiệp mở đơn cũng thấy danh sách mới nhất.
8. Là nhân viên điều hành, tôi muốn nhận biết đơn đang chờ hủy hoặc đổi chuyến để tránh chuyển khách trước khi có kết quả.
9. Là nhân viên điều hành, tôi muốn xuất danh sách đoàn ra Excel để tra cứu khi mất mạng.

#### Hẹn khách và gửi thông báo

10. Là nhân viên điều hành, tôi muốn đặt giờ và địa điểm riêng cho mỗi chuyến để hai đoàn cùng hành trình có thể tập trung ở hai nơi khác nhau.
11. Là nhân viên điều hành, tôi muốn hẹn đoàn từ tối hôm trước để chuẩn bị cho chuyến đi lúc rạng sáng.
12. Là người đặt tour, tôi muốn xem địa chỉ, bản đồ, số liên hệ và lưu ý trong đơn để hướng dẫn cả đoàn đến đúng nơi.
13. Là người đặt tour, tôi muốn nhận thư nhắc trước giờ hẹn 24 giờ để kịp chuẩn bị.
14. Là người đặt tour xác nhận sát giờ, tôi muốn nhận ngay thông tin tập trung còn hiệu lực để kịp tham gia chuyến đi.
15. Là nhân viên điều hành, tôi muốn quyết định có báo cho khách khi đổi giờ hoặc địa điểm để chủ động thông tin cho đoàn.
16. Là nhân viên điều hành, tôi muốn xem trước thư, thêm lời nhắn và chọn đơn nhận để gửi đúng nội dung cho từng nhóm.
17. Là nhân viên điều hành, tôi muốn biết đơn nào thiếu email hoặc đã được gửi cùng nội dung để chủ động gọi điện hoặc tránh gửi trùng.
18. Là người đặt tour, tôi muốn biết còn thiếu thông tin của bao nhiêu người và cách bổ sung để hoàn tất danh sách.
19. Là nhân viên điều hành, tôi muốn xem kết quả từng thư và gửi lại thư lỗi để tránh gửi lại cho cả đoàn.

#### Tập trung và điểm danh

20. Là nhân viên tại điểm tập trung, tôi muốn chủ động bắt đầu tập trung khi sẵn sàng để điểm danh mà vẫn có thể nhận khách đủ điều kiện.
21. Là người đặt tour, tôi muốn biết khi nào cần liên hệ nhân viên để điều chỉnh danh sách sau khi đoàn bắt đầu tập trung.
22. Là nhân viên tại điểm tập trung, tôi muốn điểm danh từng người hoặc cả nhóm cùng đơn trên điện thoại để kiểm đếm nhanh.
23. Là nhân viên tại điểm tập trung, tôi muốn bổ sung tên và nhóm tuổi cho khách vừa đến để ghi nhận đúng người vào chỗ còn trống.
24. Là nhân viên tại điểm tập trung, tôi muốn sửa kết quả điểm danh khi bấm nhầm để số người có mặt luôn chính xác.
25. Là nhân viên điều hành, tôi muốn phân biệt sửa thông tin với thay hành khách để kết quả điểm danh đi theo đúng người.
26. Là nhân viên điều hành, tôi muốn được cảnh báo trước khi xóa người đã có mặt để tránh bỏ sót khách khi chốt đoàn.
27. Là nhân viên tại điểm tập trung, tôi muốn thấy khoản còn phải thu và vẫn ghi nhận khách có mặt để có thể đối chiếu với bộ phận thu tiền.

#### Chốt đoàn và tra cứu

28. Là người xác nhận khởi hành, tôi muốn biết đơn nào còn giữ chỗ để xử lý trước khi xe chạy.
29. Là người xác nhận khởi hành, tôi muốn thấy yêu cầu hủy và đổi chuyến đang chờ ở cả hai chiều để tránh chốt nhầm danh sách.
30. Là người xác nhận khởi hành, tôi muốn kiểm tra số người chưa điểm danh trước khi xác nhận vắng mặt để không phải nhập tên giả cho chỗ trống.
31. Là người xác nhận khởi hành, tôi muốn biết nếu danh sách thay đổi trong lúc chốt để kiểm tra lại những người vừa được cập nhật.
32. Là nhân viên bán tour, tôi muốn thấy chuyến đã khởi hành đóng bán để tránh nhận thêm khách sau khi đoàn đã đi.
33. Là nhân viên thu tiền, tôi muốn tiếp tục xử lý khoản còn thiếu và tiền hoàn hợp lệ sau khi chốt đoàn để hoàn tất công việc trên đơn.
34. Là quản lý, tôi muốn mở lại chuyến kèm lý do để sửa kết quả điểm danh mà vẫn giữ chuyến đóng bán.
35. Là quản lý, tôi muốn xem lịch sử theo chuyến để đối chiếu ai đã thay đổi điểm hẹn, gửi thư, điểm danh hoặc mở lại chuyến.
36. Là quản trị viên, tôi muốn giữ cách cấp quyền Xem và Sửa hiện tại để quản lý điều hành theo vai trò đã có.

#### Hủy chuyến và xử lý đơn

37. Là quản lý, tôi muốn xem số đơn, số khách và tiền còn giữ trước khi hủy để đánh giá tác động.
38. Là nhân viên điều hành, tôi muốn đóng bán khi còn cân nhắc để tạm ngừng nhận khách mà vẫn giữ chuyến.
39. Là người đặt tour chưa thanh toán, tôi muốn biết chỗ đã được giải phóng để tránh chuyển tiền theo QR cũ.
40. Là khách có đơn đã xác nhận miễn phí, tôi muốn được chọn lịch khác để tiếp tục chuyến đi.
41. Là khách đã cọc, tôi muốn chọn đổi chuyến hoặc nhận lại toàn bộ tiền còn giữ để chủ động sắp xếp.
42. Là khách đã gửi yêu cầu, tôi muốn biết kết quả khi một trong hai chuyến bị hủy để tránh gửi trùng.
43. Là chủ đơn, tôi muốn thay đổi lựa chọn trước khi nhân viên xác nhận để kịp điều chỉnh lịch.
44. Là nhân viên bán tour, tôi muốn kiểm tra chỗ và báo chênh lệch trước khi đổi để khách đồng ý đúng mức giá.
45. Là khách đổi chuyến, tôi muốn giữ mã đơn và lịch sử thanh toán để kiểm tra phần còn thiếu hoặc được hoàn.
46. Là người đặt hộ, tôi muốn nhận thông báo hủy tại địa chỉ liên hệ để kịp báo cho đoàn.
47. Là nhân viên điều hành, tôi muốn biết đơn nào thiếu email hoặc gửi lỗi để liên hệ trực tiếp.
48. Là quản lý, tôi muốn chia các đơn bị ảnh hưởng cho nhiều người để liên hệ kịp thời.
49. Là nhân viên phụ trách, tôi muốn lưu từng lần liên hệ và hẹn lại để đồng nghiệp tiếp tục hỗ trợ khi bàn giao.
50. Là quản lý, tôi muốn nhận biết khách chưa phản hồi quá hạn để can thiệp mà vẫn bảo toàn quyền lợi của họ.
51. Là nhân viên tài chính, tôi muốn lọc khoản chờ hoàn trên nhiều chuyến để ưu tiên khoản sắp đến hạn.
52. Là nhân viên đối soát, tôi muốn phát hiện tiền về sau khi hủy để xử lý mà không khôi phục đơn.
53. Là quản lý, tôi muốn xem kết quả từng lần hủy để theo dõi một đơn đã đổi chuyến nhiều lần.

#### Kết thúc chuyến và bàn giao

54. Là nhân viên điều hành, tôi muốn nhận cảnh báo quá ngày về dự kiến để kiểm tra tình trạng đoàn.
55. Là nhân viên phụ trách, tôi muốn ghi giờ về thực tế và kết quả tổ chức để giải thích thay đổi hành trình.
56. Là quản lý, tôi muốn biết sự cố nào còn cản trở kết chuyến để ưu tiên an toàn cho khách.
57. Là nhân viên bán tour, tôi muốn bàn giao công nợ từng đơn để tiếp tục thu sau khi đoàn về.
58. Là nhân viên xử lý đơn, tôi muốn ghi giảm giá dịch vụ bị cắt hoặc phụ thu đã thỏa thuận để tính lại đúng số tiền.
59. Là nhân viên thu tiền, tôi muốn phân biệt tiền đã nhận của khách và tiền đã nộp công ty để tránh thu hai lần.
60. Là nhân viên tài chính, tôi muốn theo dõi tiền tạm ứng, chi hộ và khoản phải trả nhà cung cấp để đối chiếu chứng từ.
61. Là nhân viên chăm sóc khách hàng, tôi muốn nhận bàn giao phản ánh chưa giải quyết để tiếp tục hỗ trợ khách.
62. Là người nhận việc, tôi muốn lọc việc của mình theo hạn để biết việc nào cần làm hôm nay.
63. Là quản lý, tôi muốn đổi người phụ trách hoặc hạn xử lý kèm lý do để truy được lịch sử bàn giao.
64. Là nhân viên kế toán, tôi muốn tiến độ thu, hoàn và đối soát cập nhật theo giao dịch để tránh xác nhận trùng.
65. Là quản lý, tôi muốn bổ sung việc sau ngày về để tiếp nhận khiếu nại hoặc hóa đơn đến muộn.
66. Là nhân viên điều hành, tôi muốn sửa kết quả kết chuyến mà vẫn giữ việc đã giao để không phải bàn giao lại.
67. Là chủ đơn, tôi muốn xem tình trạng thực tế của đoàn để biết hành trình đã kết thúc hay chưa.
68. Là người đặt tour có khách tham gia, tôi muốn nhận thư cảm ơn và thông tin liên hệ để được hỗ trợ sau chuyến.

## Hành vi mong muốn

### Tìm chuyến và phân công

- Đặt **Điều hành chuyến** ngay dưới **Lịch khởi hành** trên Dashboard. Lịch khởi hành hiển thị trạng thái điều hành và có thao tác **Điều hành** để mở đúng chuyến.
- Mặc định liệt kê từ hôm nay theo giờ Việt Nam, ngày gần nhất trước. Tìm theo mã chuyến hoặc hành trình. Thanh công cụ có bốn bộ lọc chính gồm ngày khởi hành, trạng thái điều hành, người phụ trách và **Cần xử lý**. Bộ lọc **Cần xử lý** nhóm chuyến thiếu thông tin tập trung và chuyến có hành khách thiếu thông tin. Chọn ngày trong quá khứ hoặc trạng thái **Đã khởi hành** để tra cứu các chuyến cũ.
- Tiêu đề **Ngày khởi hành** cho sắp xếp tăng hoặc giảm trên toàn bộ kết quả đã lọc trước khi phân trang. Đổi thứ tự đưa danh sách về trang đầu.
- Mỗi dòng hiển thị mã chuyến, hành trình, ngày khởi hành, số khách đã xác nhận trên sức chứa, số người đủ thông tin và số người có mặt trên tổng số khách đã xác nhận, giờ tập trung, người phụ trách và trạng thái điều hành.
- Mỗi chuyến có tối đa một nhân viên phụ trách chính. Cho phép để trống, thay đổi hoặc bỏ phân công. Chỉ chọn nhân viên nội bộ đang hoạt động có quyền xem Điều hành chuyến. Phân công không cấp quyền và không hạn chế nhân viên khác đã có quyền.
- Chi tiết chuyến mở trong sheet bên phải và tóm tắt số khách, hồ sơ hành khách và số người có mặt. Mở **Danh sách đoàn** từ menu chuyến để xem, bổ sung hành khách và điểm danh trên cùng một bảng. Thanh cuối khung mở riêng hộp soạn **Gửi thông báo** và **Lịch sử thông báo**. Khi đóng sheet, danh sách giữ bộ lọc và trang đang xem.

### Danh sách đoàn

- Lấy toàn bộ chỗ của đơn **Đã xác nhận** trên chuyến, kể cả đơn mới đặt cọc, còn nợ hoặc miễn phí. Mỗi người lớn, trẻ em và em bé chiếm một dòng. Không tự thêm người đặt tour. Đơn chờ thanh toán và đơn đã hủy không thuộc danh sách.
- Tìm theo hành khách, lọc nhóm tuổi và tình trạng thông tin, cho phép nhóm theo mã đơn. Mỗi chỗ chưa nhập tên hiện **Chưa bổ sung** theo số lượng còn thiếu của từng nhóm tuổi. Không tạo tên giả.
- Đủ thông tin khi có họ tên và nhóm tuổi. Ngày sinh, giới tính, số điện thoại và ghi chú là tùy chọn. Áp dụng quy tắc tính tuổi và giới hạn từng nhóm của [Đơn đặt tour](dashboard-bookings.md). Bổ sung ngay tại chuyến hoặc lúc điểm danh sẽ cập nhật cùng danh sách trên đơn.
- Cảnh báo số tiền còn phải thu trên đơn. Cho phép điểm danh khách còn nợ. Nhân viên thu tiền tại chức năng hiện có.
- Đơn đã xác nhận có yêu cầu hủy hoặc đổi chuyến đang chờ vẫn thuộc chuyến hiện tại, kèm cảnh báo **Đang chờ xử lý yêu cầu**. Chỉ chuyển danh sách khi đổi chuyến thành công.

| Thao tác                                       | Kết quả trên danh sách đoàn                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| Sửa thông tin hoặc sắp xếp lại cùng hành khách | Giữ định danh và kết quả điểm danh, kể cả khi trùng tên với người khác.            |
| Thay hành khách                                | Dùng thao tác riêng. Giữ lịch sử người cũ, người mới bắt đầu ở **Chưa điểm danh**. |
| Xóa người đã có mặt                            | Cảnh báo và yêu cầu xác nhận trước khi xóa. Hủy thao tác giữ nguyên danh sách.     |
| Đổi chuyến                                     | Chuyển khách sang chuyến mới, điểm danh lại và giữ lịch sử chuyến cũ.              |
| Hủy đơn                                        | Loại khỏi danh sách đang sử dụng và giữ lịch sử.                                   |

### Thông tin tập trung

Mỗi chuyến có một điểm hẹn chung. Thông tin đầy đủ gồm ngày, giờ, tên địa điểm và địa chỉ. Nhân viên có thể thêm liên kết Google Maps, số điện thoại liên hệ và lưu ý. Ngày tập trung là ngày khởi hành hoặc ngày liền trước, theo giờ Việt Nam.

Chi tiết đơn trên Dashboard và trang của khách dùng thông tin của chính chuyến. Khi chưa thiết lập, hiển thị **Sẽ được thông báo trước ngày khởi hành**. Không lấy nội dung giới thiệu hành trình làm điểm hẹn thay thế. Khi có thông tin, khách xem được cả bản đồ, số liên hệ và lưu ý đã cung cấp. Nhân viên còn xem được kết quả điểm danh từng người trong chi tiết đơn.

### Thông báo cho người đặt tour

Mỗi lần gửi tạo một thư cho mỗi đơn được chọn. Ưu tiên email liên hệ trên đơn, sau đó đến email tài khoản sở hữu đơn. Nếu thiếu cả hai, bỏ qua đơn đó, báo nhân viên liên hệ bằng điện thoại và tiếp tục gửi cho các đơn hợp lệ. Quy tắc này chỉ áp dụng cho thư điều hành. Giữ nguyên người nhận thư giao dịch và thanh toán.

| Loại thư                | Tự động                                     | Thao tác của nhân viên                                                                                                                                                  |
| ----------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nhắc khởi hành          | Trước giờ tập trung 24 giờ nếu đủ thông tin | Chủ động nhắc khi đủ ngày giờ, tên địa điểm và địa chỉ.                                                                                                                 |
| Báo thay đổi            | Không                                       | Khi lưu thay đổi giờ hoặc điểm hẹn, hỏi nhân viên có gửi thông báo không. Cho phép lưu mà chưa gửi.                                                                     |
| Nhắc bổ sung hành khách | Không                                       | Chọn đơn thiếu thông tin, báo số người còn thiếu. Dẫn đến chi tiết đơn nếu khách có tài khoản sở hữu đơn và còn quyền sửa. Trường hợp khác hướng dẫn liên hệ nhân viên. |

- **Gửi thủ công.** Chọn các đơn muốn gửi. Màn soạn điền sẵn tiêu đề và nội dung email theo từng đơn. Nhân viên có thể sửa trực tiếp hoặc khôi phục mẫu. Khi chọn nhiều đơn, mỗi đơn dùng bản sửa của chính đơn đó hoặc mẫu tương ứng. Với thư nhắc bổ sung hành khách, nhân viên tích từng đơn thiếu thông tin. Kiểm tra điều kiện gửi và nội dung trùng trước khi gửi. Theo dõi kết quả trong **Lịch sử thông báo**.
- **Nhắc bù.** Nếu đã qua mốc 24 giờ nhưng chưa tới giờ tập trung, gửi ngay khi đơn được xác nhận, chuyển đến chuyến mới hoặc khi chuyến vừa đủ thông tin. Tạm dừng nhắc tự động khi có yêu cầu hủy hoặc đổi chuyến đang chờ. Kiểm tra lại khi khách rút yêu cầu hoặc nhân viên từ chối. Nếu còn đủ điều kiện và chưa nhắc, gửi bù trong khoảng thời gian trên.
- **Đổi lịch hẹn.** Tính lại mốc nhắc cho đơn chưa được nhắc. Đơn đã được nhắc không tự nhận thêm thư nhắc chỉ vì giờ hẹn thay đổi. Hủy thư đang chờ có nội dung cũ. Kiểm tra lại chuyến, đơn, địa chỉ nhận và nội dung ngay trước khi gửi. Không gửi nhắc tự động từ giờ tập trung trở đi hoặc khi chuyến đã khởi hành.
- **Theo dõi.** Lịch sử thông báo cho biết loại thư, mã đơn, người nhận, thời gian, người gửi hoặc hệ thống và kết quả. Phân biệt chờ gửi, đã gửi, thất bại và thư bị hủy do thông tin cũ. Đã gửi nghĩa là nhà cung cấp tiếp nhận thư. Cho phép gửi lại các thư thất bại sau khi kiểm tra điều kiện hiện tại.

### Điểm danh và khởi hành

Nhân viên chủ động chuyển trạng thái. Thời điểm bắt đầu tập trung là lúc nhân viên thực hiện thao tác, có thể khác giờ hẹn ghi trong thư.

| Thao tác                                   | Chuẩn bị          | Đang tập trung | Đã khởi hành               |
| ------------------------------------------ | ----------------- | -------------- | -------------------------- |
| Xem, tra cứu lịch sử và xuất Excel         | Có                | Có             | Có                         |
| Cập nhật hành khách theo hạn sửa đơn       | Có                | Có             | Không                      |
| Cập nhật điểm hẹn, gửi thông báo           | Có                | Có             | Không                      |
| Bắt đầu tập trung                          | Từ ngày tập trung | Không          | Không                      |
| Điểm danh, sửa kết quả, xác nhận khởi hành | Không             | Có             | Không                      |
| Mở lại chuyến để điểm danh                 | Không             | Không          | Có, cần quyền Sửa và lý do |

1. **Bắt đầu tập trung.** Chuyến chuyển sang **Đang tập trung**. Không tự đóng bán. Có thể nhận thêm khách nếu còn chỗ và đáp ứng điều kiện đặt tour. Từ lúc này, khách không tự sửa danh sách hành khách hoặc gửi yêu cầu hủy, đổi chuyến mới, kể cả khi tập trung tối hôm trước. Hướng dẫn khách liên hệ nhân viên. Các giới hạn sớm hơn của [đơn khách hàng](customer-bookings.md) vẫn áp dụng.
2. **Điểm danh.** Trên điện thoại hoặc máy tính, đánh dấu từng người hoặc cả nhóm cùng đơn. Mỗi người có một kết quả **Chưa điểm danh**, **Có mặt** hoặc **Vắng mặt**. Cho phép sửa khi nhầm. Khi còn chỗ chưa có tên, yêu cầu bổ sung họ tên và nhóm tuổi trước khi đánh dấu có mặt, kể cả khi điểm danh theo nhóm. Ghi người thao tác và thời gian.
3. **Kiểm tra trước khi khởi hành.** Chặn xác nhận nếu còn đơn chờ thanh toán đang giữ chỗ hoặc yêu cầu hủy, đổi chuyến đang chờ liên quan đến chuyến. Kiểm tra cả chuyến hiện tại và chuyến được đề nghị chuyển đến. Hiển thị danh sách cần xử lý để nhân viên có quyền xác nhận hoặc hủy đơn, giải quyết yêu cầu rồi kiểm tra lại. Đơn đã xác nhận còn nợ không phải đơn đang giữ chỗ.
4. **Chốt đoàn.** Nếu còn người chưa điểm danh, hiển thị số lượng, gồm cả chỗ chưa bổ sung tên. Yêu cầu nhân viên xác nhận chuyển toàn bộ số này thành **Vắng mặt**. Nếu nhân viên quay lại, giữ nguyên mọi kết quả. Khi xác nhận thành công, chốt danh sách, chuyển sang **Đã khởi hành** và đóng bán cùng lúc. Vắng mặt không tự hủy đơn, trả chỗ hoặc hoàn tiền.
5. **Sau khi khởi hành.** Chặn mở bán, tạo đơn, đổi chuyến vào hoặc ra, thay đổi số lượng hoặc danh sách hành khách và hủy đơn từ mọi màn hình. Vẫn cho xem, xuất Excel, thu phần còn thiếu và xử lý hoàn tiền theo quy định hiện có.
6. **Mở lại.** Bắt buộc nhập lý do. Chuyến trở về **Đang tập trung**, giữ kết quả điểm danh và trạng thái đóng bán. Không tự gửi lại thư. Chỉ mở bán khi nhân viên có quyền chủ động thực hiện và chuyến đủ điều kiện. Mở lại không gia hạn thời gian sửa đơn.

### Lịch sử, xuất Excel và Tổng quan

- **Lịch sử** của chuyến ghi thời gian, tác nhân, phân công, thay đổi thông tin tập trung cùng giá trị cũ và mới, bắt đầu tập trung, điểm danh và sửa kết quả, gửi thư và kết quả gửi, xác nhận khởi hành, mở lại và lý do. Tích hợp với Nhật ký hệ thống.
- **Xuất Excel** gồm thông tin chuyến, thông tin tập trung và danh sách đoàn. Mỗi dòng có mã đơn, họ tên, ngày sinh, nhóm tuổi, giới tính, số điện thoại, ghi chú và trạng thái điểm danh. Giữ cả các chỗ chưa bổ sung thông tin.
- **Tổng quan** tính các chuyến khởi hành trong 7 ngày gồm hôm nay và 6 ngày kế tiếp theo giờ Việt Nam, độc lập với kỳ thống kê kinh doanh. Tính cả chuyến đóng bán, loại chuyến đã khởi hành, đã hủy hoặc đã hoàn thành. Mỗi chỉ số mở danh sách Điều hành chuyến với cùng khoảng ngày và điều kiện lọc.
  - **Chuyến thiếu thông tin tập trung** chỉ tính chuyến có ít nhất một đơn đã xác nhận và còn thiếu ngày, giờ, tên địa điểm hoặc địa chỉ. Mỗi chuyến chỉ tính một lần dù thiếu nhiều trường.
  - **Hành khách thiếu thông tin** cộng số người chưa đủ họ tên và nhóm tuổi trên các đơn đã xác nhận, kể cả chỗ chưa nhập tên.

### Hủy chuyến trước khi đoàn lên đường

- Nhân viên có quyền Sửa xác nhận trực tiếp khi chuyến **Chuẩn bị** hoặc **Đang tập trung** và đoàn chưa thực sự xuất phát, kể cả đã qua giờ hẹn. Chặn hủy nếu đã từng khởi hành, kể cả mở lại để điểm danh, đã hoàn thành hoặc đã hủy. Đoàn đã đi rồi quay về sớm thuộc luồng kết thúc chuyến.
- Khi cân nhắc, có thể đóng bán theo quyền hiện có. Không bắt buộc đóng bán trước, không có bước chờ duyệt. Trước khi hủy hiển thị số đơn bị ảnh hưởng, tách đơn giữ chỗ và đã xác nhận, tổng hành khách và tổng số tiền còn giữ.
- Bắt buộc chọn lý do và nhập giải thích cho khách. Các lý do gồm không đủ khách, thời tiết hoặc thiên tai, sự cố phương tiện, nhà cung cấp không đáp ứng, thay đổi kế hoạch, yêu cầu của cơ quan có thẩm quyền và lý do khác. Ghi chú nội bộ là tùy chọn.
- Xác nhận thành công chuyển chuyến sang **Đã hủy** và đóng bán cùng lúc. Không khôi phục hoặc mở bán lại. Muốn tổ chức lại phải tạo chuyến mới. Lưu người hủy, thời điểm, lý do, nội dung và số liệu ảnh hưởng tại thời điểm hủy.

#### Giải quyết từng đơn

Dừng thu thêm, hủy yêu cầu thanh toán và QR đang chờ, dừng nhắc thanh toán, nhắc khởi hành, hẹn tập trung và bổ sung hành khách của chuyến cũ. Giữ lịch sử đơn, tiền và liên hệ. Xử lý yêu cầu đã gửi trước khi áp dụng phương án mặc định cho đơn.

| Trường hợp                                       | Kết quả                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| Đơn trên chuyến bị hủy đang yêu cầu hủy          | Chấp thuận, hủy đơn và chuyển sang chờ hoàn nếu còn giữ tiền.           |
| Đơn trên chuyến bị hủy đang yêu cầu đổi          | Giữ lịch khách đề nghị để nhân viên kiểm tra lại. Không tự chuyển.      |
| Đơn chuyến khác đề nghị chuyển đến chuyến bị hủy | Từ chối yêu cầu, báo khách, giữ đơn và chỗ ở chuyến gốc.                |
| Đơn giữ chỗ chưa thu tiền                        | Tự hủy đơn, giải phóng chỗ và hướng dẫn đặt lại.                        |
| Đơn đã xác nhận chưa thu tiền hoặc miễn phí      | Cho khách chọn đổi chuyến hoặc hủy đơn.                                 |
| Đơn đã thu tiền, kể cả chỉ đặt cọc               | Giữ đơn để khách chọn đổi chuyến hoặc nhận lại toàn bộ số tiền còn giữ. |

- Chủ tài khoản sở hữu đơn gửi lựa chọn trong chi tiết đơn trên website. Nhân viên tiếp nhận trực tiếp cả đơn không liên kết tài khoản. Khách có thể rút hoặc thay đổi trước khi nhân viên xác nhận. Sau khi đổi thành công áp dụng chính sách chuyến mới. Khi đã hủy đơn để hoàn tiền, khách không thể đổi lại lựa chọn.
- Các yêu cầu xử lý do hủy chuyến tiếp tục sau ngày đi cũ, kể cả nguyện vọng đổi đã được giữ lại. Ngoại lệ này chỉ dành cho đơn bị ảnh hưởng. Chuyến đích vẫn phải đủ điều kiện tại thời điểm xác nhận.
- Khách chọn lịch cùng tour trên website. Nhân viên có thể đổi cả sang tour khác khi khách đồng ý. Không giới hạn khoảng cách ngày giữa hai chuyến, không giữ chỗ tạm trên chuyến đích. Kiểm tra lại chuyến mở bán, chưa khởi hành, đủ chỗ cho cả đơn, nhóm tuổi, giá và quyền theo [Đơn đặt tour](dashboard-bookings.md). Nếu hết chỗ hoặc giá khác mức đã đồng ý, giữ nguyên đơn để trao đổi lại.
- Khi đổi thành công giữ mã đơn và lịch sử thu, hoàn, áp dụng giảm giá, phụ thu và giá mới. Có thể giảm giá hỗ trợ kèm lý do. Chênh lệch tính trên số tiền còn giữ. Thiếu thì thu theo đơn mới, thừa thì tiếp tục chờ hoàn dù đơn mới còn hiệu lực.
- Nếu khách chọn hoàn, nhân viên xác nhận hủy đơn, không tính phí hủy. Nhân viên xác minh thông tin nhận qua điện thoại, Zalo hoặc trực tiếp, trả tiền mặt hoặc chuyển khoản bên ngoài rồi lập [Phiếu hoàn tiền](manual-booking-refunds.md). Cho phép nhiều lần, bổ sung chứng từ sau. Thiếu thông tin thì ghi rõ lý do, giữ hạn và cảnh báo.

#### Thông báo và theo dõi hủy chuyến

- Tự động gửi một thư mỗi đơn bị ảnh hưởng ngay khi hủy thành công, gộp kết quả hủy đơn hoặc yêu cầu đã giải quyết cùng lúc. Dùng **Địa chỉ nhận thông báo khởi hành**. Nêu mã đơn, tour, ngày đi, giải thích cho khách, cách liên hệ và đúng lựa chọn theo bảng trên. Dẫn tới chi tiết đơn nếu có tài khoản. Chỉ nêu số tiền riêng của đơn cho địa chỉ tài khoản sở hữu. Giữ quy tắc thư giao dịch khi đổi hoặc hoàn sau đó.
- Thiếu email hoặc gửi lỗi thì đánh dấu cần liên hệ trực tiếp. Lỗi thư không đảo kết quả hủy. Cho phép gửi lại thư lỗi sau khi kiểm tra thông tin hiện tại.
- Trong danh sách xử lý, nhân viên có quyền xem đơn thấy số điện thoại và email liên hệ trên đơn, có thể mở ứng dụng gọi hoặc gửi thư từ từng địa chỉ. Hiển thị riêng trường hợp đơn chưa có email và trường hợp gửi email thông báo hủy thất bại.
- Tab **Xử lý hủy chuyến** trong chi tiết chuyến và bộ lọc tại **Đơn đặt tour** dùng chung dữ liệu. Hiển thị tổng đơn, số chờ xử lý, chờ hoàn, đã xử lý và số quá hạn. Từng dòng có mã đơn, người đặt, tiền còn giữ theo quyền, phụ trách, hạn, tiến độ và thao tác phù hợp.
- Mặc định giao cho nhân viên phụ trách chuyến, nếu trống thì để chưa phân công. Quản lý được phân công lại. Lưu người liên hệ, thời điểm, ghi chú và lịch hẹn lại. Trong luồng này chỉ phân công và gửi lại thư lỗi được làm hàng loạt.
- Theo dõi từng đơn bằng **Chờ liên hệ**, **Chờ phản hồi**, **Yêu cầu đổi chuyến**, **Yêu cầu hoàn tiền**, **Chờ hoàn tiền**, **Đã xử lý**. Kết quả cuối gồm hủy không cần hoàn, đã đổi chuyến, đã đổi và hoàn chênh lệch, đã hoàn toàn bộ. Không đánh dấu xong thủ công.
- Sau 48 giờ kể từ khi hủy mà chưa thống nhất phương án, cảnh báo quá hạn. Sau 7 ngày chưa nhận phản hồi, đưa vào danh sách quản lý cần can thiệp. Không tự chọn phương án hay xóa quyền lợi của khách. Cảnh báo độc lập với tiến độ.
- Hạn hoàn là hết ngày làm việc thứ ba tính từ ngày kế tiếp ngày xác nhận khoản cần hoàn theo giờ Việt Nam. Bỏ thứ Bảy và Chủ nhật, chưa loại ngày lễ. Hoàn một phần không gia hạn. Quá hạn vẫn cho phép trả tiếp.
- Tiền về muộn chuyển sang **Cần đối soát**, không tự khôi phục đơn hoặc chuyến. Sau xác minh, xử lý khoản phải trả lại nếu khách chưa chuyển, hoặc đối chiếu với đơn đã chuyển. Cảnh báo cả khi trước đó đã xử lý xong.
- Chuyến **Đang xử lý** đến khi mọi đơn đã giải quyết, không còn khoản chờ hoàn hoặc giao dịch cần đối soát liên quan, sau đó tự chuyển **Đã xử lý xong**. Nếu nghĩa vụ phát sinh lại, mở lại tiến độ tương ứng. Mỗi lần hủy có lịch sử riêng, kể cả khi chuyến thay thế cũng bị hủy. Đối chiếu các khoản đã hoàn và đang chờ để tránh hoàn trùng.

### Kết thúc chuyến sau khi đoàn về

- Chỉ xác nhận từ **Đã khởi hành** khi đoàn đã thực sự kết thúc hành trình. Dùng ngày đi và thời lượng theo [Đơn của khách hàng](customer-bookings.md) để xác định ngày về dự kiến khi đủ dữ liệu. Quá ngày dự kiến mà chưa xác nhận thì cảnh báo, không tự kết chuyến.
- Hiển thị số khách đăng ký, tham gia và vắng theo kết quả điểm danh. Xác nhận tình trạng đoàn, ghi nhận ngoại lệ như khách chủ động tách đoàn, không bắt buộc điểm danh lại.
- Nhập ngày giờ kết thúc thực tế và chọn **Hoàn thành đúng chương trình**, **Hoàn thành có thay đổi chương trình** hoặc **Kết thúc sớm do sự cố**. Bắt buộc giải thích khi về khác ngày dự kiến, mô tả thay đổi, sự cố hoặc phát sinh nếu có. Ghi chú tổng kết tùy chọn. Lưu riêng người và thời điểm xác nhận.
- Hiển thị số đơn còn nợ, tổng còn phải thu, khoản phải hoàn và việc cần bàn giao. Nêu rõ từng lý do chặn để nhân viên xử lý. Khi đủ điều kiện, chuyển **Đã hoàn thành**, giữ đóng bán và bàn giao các việc còn mở cùng lần xác nhận. Không cần người nhận xác nhận trước.

#### Điều kiện chốt và bàn giao

| Tình huống                                                                                                        | Xử lý trước khi xác nhận                                                             |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Chưa xác định tình trạng khách, sự cố an toàn chưa được kiểm soát hoặc ca cấp cứu chưa được tiếp nhận             | Chặn đến khi xác minh, kiểm soát sự cố và có phương án tiếp nhận an toàn.            |
| Đã nhận tiền khách nhưng chưa ghi thu, kể cả phụ thu                                                              | Chặn đến khi ghi nhận đủ khoản thu và lập phiếu thu tiền mặt nếu nhận tiền mặt.      |
| Thiếu hụt tiền chưa giải trình                                                                                    | Chặn đến khi có giải trình và quản lý xác nhận hướng xử lý.                          |
| Công việc mở thiếu người phụ trách hoặc hạn                                                                       | Chặn và chỉ rõ thông tin còn thiếu.                                                  |
| Đơn còn nợ hoặc khoản hoàn đã thống nhất                                                                          | Bàn giao theo đơn, số tiền và ngày dự kiến thu hoặc hạn hoàn.                        |
| Khách báo đã chuyển nhưng chưa xác minh                                                                           | Bàn giao đối soát, giữ số thu đã xác nhận. Không coi lời báo của khách là đã trả đủ. |
| Đã lập phiếu thu nhưng chưa nộp tiền về công ty                                                                   | Ghi số tiền đang giữ và giao việc nộp tiền. Người giữ không tự xác nhận đã nộp.      |
| Nhà cung cấp chưa gửi hóa đơn, tiền xe, phòng, ăn uống, vé, tạm ứng hoặc nhân viên chi hộ                         | Bàn giao từng khoản, kể cả chưa xác định được số tiền.                               |
| Phụ phí còn tranh chấp, khiếu nại chất lượng, bồi thường, thất lạc hành lý khi khách an toàn hoặc yêu cầu hóa đơn | Bàn giao việc cần giải quyết. Không tự tính khoản chưa thống nhất vào công nợ.       |

#### Điều chỉnh tiền trên đơn và chi phí nội bộ

- Sau khởi hành, kể cả đã hoàn thành, nhân viên có quyền Sửa đơn được ghi giảm giá do dịch vụ bị cắt hoặc phụ thu đã thống nhất với khách. Bắt buộc lý do, lưu số tiền trước và sau, giữ đơn giá gốc, hành trình và hành khách. Tính lại số còn phải thu hoặc cần hoàn theo số tiền còn giữ, cập nhật công việc liên quan. Không mở rộng các quyền sửa khác.
- Mỗi khoản nội bộ có loại chi phí, tổ chức hoặc cá nhân liên quan, nội dung, số tiền nếu đã xác định, tình trạng thanh toán, người phụ trách, hạn và chứng từ nếu có. Phân biệt tiền công ty tạm ứng với tiền cá nhân chi hộ. Theo dõi riêng các khoản này, không tính vào [Thực thu](../GLOSSARY.md#tổng-quan) và không ghi thu khách lần hai khi nộp tiền.

#### Công việc sau chuyến

- Tab **Công việc sau chuyến** hiển thị tiến độ và tổng tiền theo loại việc của chuyến. Mục **Công việc cần xử lý** trong Điều hành chuyến tổng hợp nhiều chuyến, lọc theo việc của tôi, chưa hoàn thành, đến hạn hôm nay, quá hạn, loại việc, người phụ trách và chuyến. Liên kết đến đơn, giao dịch hoặc phiếu tương ứng theo quyền.
- Mỗi việc có loại, nội dung, chuyến, đơn và số tiền nếu có, người phụ trách, hạn, chứng từ, lịch sử thay đổi và kết quả bắt buộc khi hoàn tất. Tiến độ gồm **Chờ xử lý**, **Đang xử lý**, **Đã hoàn thành**. Quá hạn là cảnh báo riêng. Đổi người hoặc hạn phải ghi lý do.
- Thu nợ, hoàn tiền và đối soát tự hoàn thành theo kết quả thu đủ, hoàn đủ hoặc giao dịch đã xử lý. Hủy phiếu làm phát sinh lại nghĩa vụ thì tự mở lại việc. Không xác nhận thủ công thay cho kết quả tài chính.
- Thanh toán nhà cung cấp, quyết toán tạm ứng, hoàn trả nhân viên chi hộ và nộp tiền về công ty cần người có quyền xác nhận kết quả kèm chứng từ ảnh hoặc PDF. Người nhận xác nhận nộp tiền. Khiếu nại và sự cố cần ghi kết quả, chứng từ tùy chọn. Giữ quy định chứng từ riêng của Phiếu hoàn tiền cho khách.
- Danh sách chuyến hiển thị **Đã xử lý xong** hoặc số việc còn mở và số quá hạn bên cạnh trạng thái điều hành. Cho phép thêm việc, xử lý công nợ, bổ sung chứng từ hoặc giải quyết khiếu nại sau kết chuyến. Tự cập nhật tiến độ, giữ **Đã hoàn thành**.
- **Mở lại chuyến đã hoàn thành** chỉ để sửa kết quả điều hành. Bắt buộc lý do, đưa về **Đã khởi hành**, giữ đóng bán, lịch sử, giao dịch và các việc đã giao. Xác nhận lại sau khi sửa, không nhân đôi công việc.

#### Trạng thái và thư cho khách

- Đơn thuộc chuyến **Chuẩn bị**, **Đang tập trung**, **Đã khởi hành**, **Đã hoàn thành** lần lượt hiển thị **Sắp khởi hành**, **Đang tập trung**, **Đang diễn ra**, **Đã hoàn thành** theo điều hành thực tế. Với chuyến đã hủy, hiển thị thông báo và phương án tương ứng cho đơn bị ảnh hưởng. Khi đổi xong theo chuyến mới. Dữ liệu cũ thiếu thông tin điều hành vẫn phân loại theo lịch trình.
- Khi xác nhận hoàn thành, gửi một thư cảm ơn cho người đặt của mỗi đơn có ít nhất một hành khách thực tế tham gia. Nêu tour, thời gian, mã đơn, cách liên hệ hỗ trợ và liên kết chi tiết nếu có tài khoản. Không gửi lại khi mở rồi kết chuyến lại. Khách không thấy công việc, công nợ nội bộ hay kết quả điểm danh.

## Quyền và contract liên quan

### Phân quyền

Giữ [bốn cột Xem, Tạo, Sửa, Xóa](dashboard-permissions.md), không thêm nhóm quyền hoặc thay đổi cách cấp quyền. Cùng quy tắc cho mọi điểm vào và BFF.

| Trang                                 | Quyền áp dụng                                                                                                                                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Điều hành chuyến                      | **Xem** để đọc chuyến, đoàn, lịch sử, chỉ số và công việc. **Sửa** cho phân công, điểm hẹn, điểm danh, gửi thư, chốt đoàn, xuất Excel, hủy, kết thúc, mở lại và quản lý công việc. Tạo và Xóa để trống. |
| Đơn đặt tour                          | Giữ quyền xem và sửa hiện có cho dữ liệu đơn, hành khách, xác nhận, hủy đơn, đổi chuyến và điều chỉnh giá, kể cả ngoại lệ sau khởi hành.                                                                |
| Lịch khởi hành và các trang tài chính | Giữ quyền hiện có cho mở bán, thu tiền, hoàn tiền và đối soát. Xác nhận tài chính nội bộ tuân theo quyền tài chính hiện có và điều kiện người nhận tiền.                                                |

Phân công không cấp thêm quyền. Xử lý tự động khi hủy chuyến không cho phép người hủy thao tác riêng trên đơn hoặc phiếu ngoài quyền đã có. Chỉ chủ tài khoản sở hữu đơn được xem và gửi lựa chọn trên website. Email nhận thông báo không cấp quyền xem đơn. Phản hồi cho khách không chứa danh sách đoàn, kết quả điểm danh, lịch sử điều hành, chứng từ hay ghi chú nội bộ.

- Quản trị viên xem công việc của mọi người và việc chưa phân công theo quyền nghiệp vụ. Nhân viên chỉ thấy công việc mà họ đang phụ trách, kể cả danh sách theo chuyến, lịch sử của việc và chứng từ. API kiểm tra người phụ trách khi cập nhật việc và tải chứng từ. Số việc đang mở chỉ tính các việc tài khoản thấy được. Quyền tài chính hiện có vẫn áp dụng.

### Quyết định triển khai và tính nhất quán

- Dashboard và trang khách gọi BFF qua HTTP. BFF kiểm tra phiên và quyền, chuyển yêu cầu qua gRPC. Booking quản lý thông tin điều hành theo chuyến, tham chiếu nhân viên nội bộ từ Identity và dùng danh sách hành khách trên đơn làm nguồn chung.
- **Định danh hành khách.** Cả trang khách và Dashboard dùng cùng định danh khi đọc và lưu lại người đã có trên đơn. Booking kiểm tra định danh thuộc đúng đơn và chỉ xuất hiện một lần trong danh sách gửi lên. Giữ mã đã có, cấp mã ổn định cho người trên đơn cũ còn thiếu mã. Người được thêm hoặc thay thế nhận mã riêng. Không dùng họ tên hay thứ tự dòng để ghép kết quả điểm danh.
- **Kết quả điểm danh.** Gắn kết quả với đúng hành khách trong chuyến đang tham gia. Khi đổi chuyến, giữ lịch sử ở chuyến cũ và bắt đầu lại ở chuyến mới. Khi xóa, thay người hoặc hủy đơn, vẫn tra cứu được lịch sử trước thay đổi. Chỗ chưa có tên vẫn được tính theo đơn và nhóm tuổi khi chốt vắng mặt.
- Danh sách và chi tiết trả số liệu theo cùng điều kiện lọc. Lịch khởi hành trả trạng thái điều hành. Chi tiết đơn trả thông tin tập trung theo chuyến hiện tại và chỉ trả kết quả điểm danh cho nhân viên có quyền. Tổng quan áp dụng [quyền xem từng chỉ số](dashboard-overview.md).
- Booking kiểm tra lại trạng thái chuyến, danh sách đoàn, chỗ đang giữ và yêu cầu đang chờ lúc ghi. Nếu dữ liệu thay đổi làm sai điều kiện hoặc thay đổi nhóm sắp bị đánh dấu vắng, báo nhân viên kiểm tra lại trước khi chốt. Không lưu một phần kết quả điểm danh, trạng thái chuyến hoặc trạng thái bán khi xác nhận thất bại. Cùng quy tắc áp dụng khi thao tác đồng thời từ Đơn đặt tour, Lịch khởi hành và trang khách.
- Booking xác định đơn đủ điều kiện và chuyển thư qua Notification. Dùng [cơ chế thử lại và chống trùng](retry-and-outbox.md) để một lần gửi bị mất phản hồi không tạo thêm thư. Phân biệt lần thử lại với thao tác gửi mới có chủ đích. Lưu thay đổi và sự kiện nhật ký cùng giao dịch theo [quyết định về Nhật ký hệ thống](../adr/0008-system-audit-logs.md).
- Mở rộng kết quả đọc chuyến và đơn qua BFF với trạng thái, lựa chọn, tiến độ, hạn và số liệu theo quyền. Booking giữ lịch sử theo chuyến và đơn qua từng lần chuyển. Payment cung cấp kết quả [thu và đối soát](dashboard-payments.md), hoàn và hủy phiếu. Cập nhật đúng việc liên quan khi nhận lại cùng một kết quả hoặc nhận kết quả muộn.
- Kiểm tra lại điều kiện khi hủy, kết thúc, mở lại và xác nhận lựa chọn. Nếu dữ liệu ảnh hưởng đã thay đổi, yêu cầu xem lại. Không để hủy và khởi hành cùng thành công, mất giao dịch, tạo trùng việc hoặc gửi trùng thư khi thử lại. Ghi lịch sử thay đổi, phân công, hạn, chứng từ và kết quả theo tác nhân.

## Cách nghiệm thu

Ưu tiên các kiểm thử HTTP qua BFF hiện có về điều kiện khởi hành, thông báo, đổi chuyến và thanh toán. Dùng cùng tình huống để kiểm tra Booking, Payment và Notification qua kết quả đọc lại, hành trình Dashboard, trang khách và email nhận được. Kiểm soát thời gian và mô phỏng giao dịch đến muộn, thao tác đồng thời, thử lại sau mất phản hồi.

Kiểm tra kết quả người dùng quan sát được qua API, màn hình, thư và file tải xuống. Với thao tác bị từ chối, đọc lại dữ liệu để xác nhận phần đã lưu trước đó vẫn nguyên vẹn. Tránh phụ thuộc vào thứ tự gọi hàm hoặc cấu trúc bảng nội bộ.

- **API qua BFF.** Theo các kiểm thử HTTP hiện có về hành khách, đổi chuyến, yêu cầu của khách, quyền và nhắc thanh toán. Dùng phiên khách, nhân viên có quyền khác nhau, dữ liệu đặt tour và đồng hồ kiểm soát được. Kiểm tra phản hồi rồi đọc lại chuyến, đơn và lịch sử qua API sau cả thành công lẫn từ chối.
- **Giao diện.** Đi từ Tổng quan hoặc Lịch khởi hành đến chi tiết chuyến, kiểm tra thao tác trên máy tính và điện thoại, đối chiếu với chi tiết đơn ở cả Dashboard và tài khoản khách. Kiểm tra nội dung tiếng Việt và tiếng Anh, trạng thái trống, lỗi và thiếu quyền.
- **Email và Excel.** Thu thư tại đầu ra thử nghiệm của Notification, không gửi khách thật. Đối chiếu địa chỉ, nội dung, liên kết, mốc thời gian và số thư. Mở file Excel tải xuống và so sánh từng dòng với danh sách đoàn, gồm cả tên có dấu và các chỗ trống.

## Tiêu chí nghiệm thu

### Chuyến và danh sách đoàn

- [ ] Menu, thao tác từ Lịch khởi hành và liên kết Tổng quan mở đúng dữ liệu theo quyền. Mặc định thấy chuyến gần nhất từ hôm nay. Lọc được chuyến đã qua, đã khởi hành, chuyến thiếu thông tin và chuyến tôi phụ trách.
- [ ] Giao, đổi và bỏ một người phụ trách chính được lưu đúng. Người không hoạt động hoặc thiếu quyền xem không được chọn. Đồng nghiệp có quyền vẫn hỗ trợ được khi chưa được giao chuyến.
- [ ] Đơn đã xác nhận 5 chỗ, có tên 3 người, hiện 5 dòng và thiếu 2 người đúng nhóm tuổi. Không tự thêm người đặt. Đơn chờ và đã hủy không làm tăng số khách trong đoàn.
- [ ] Bổ sung họ tên và nhóm tuổi tại chuyến cập nhật đơn và số đếm ngay khi lưu thành công. Thiếu trường tùy chọn vẫn được tính đủ. Vượt số chỗ theo nhóm bị từ chối và giữ nguyên dữ liệu cũ.
- [ ] Với hai người trùng tên, sửa chính tả hoặc đổi thứ tự vẫn giữ đúng kết quả từng người. Khi thay một hành khách, chỉ người thay thế bắt đầu ở trạng thái Chưa điểm danh. Hủy thao tác xóa người đã có mặt không làm mất kết quả.
- [ ] Mở đơn cũ có hành khách thiếu định danh, cho khách sửa khi còn hạn rồi để nhân viên lưu lại danh sách. Sau khi bắt đầu tập trung, điểm danh một người và sửa thông tin người khác. Tải lại cả đơn và chuyến vẫn thấy kết quả gắn với đúng người.
- [ ] Gửi danh sách có hai dòng dùng chung định danh hoặc dùng định danh từ đơn khác bị từ chối. Danh sách và kết quả điểm danh của cả hai đơn giữ nguyên.
- [ ] Đơn đang chờ đổi vẫn ở chuyến cũ có cảnh báo. Đổi thành công chuyển khách sang chuyến mới ở trạng thái chưa điểm danh. Đổi thất bại giữ dữ liệu cũ. Hủy đơn loại khách khỏi danh sách và giữ lịch sử.

### Điểm hẹn và thông báo

- [ ] Hai chuyến cùng hành trình có thể có điểm hẹn khác nhau. Khi chưa cấu hình, khách thấy nội dung chờ thông báo dù trang giới thiệu có địa chỉ. Ngày tập trung ngoài hai ngày cho phép bị từ chối.
- [ ] Chuyến hẹn 23:00 ngày 24/12 cho ngày đi 25/12 được nhắc lúc 23:00 ngày 23/12 theo giờ Việt Nam. Không gửi nhắc khi thiếu trường bắt buộc. Bổ sung đủ lúc 15:00 ngày 24/12 thì gửi bù một lần.
- [ ] Xác nhận đơn hoặc đổi đến chuyến trong vòng 24 giờ trước giờ hẹn được nhắc bù. Đúng hoặc sau giờ hẹn không tự nhắc. Tạm dừng khi có yêu cầu đang chờ, kiểm tra lại sau khi rút hoặc từ chối. Đơn đã hủy không được nhận thư nhắc.
- [ ] Đổi giờ trước khi nhắc làm thay đổi mốc gửi và hủy thư chờ đã cũ. Đổi sau khi nhắc không tự gửi thêm. Lưu thay đổi không gửi thư nếu nhân viên từ chối gửi. Chấp nhận gửi chỉ gửi thông báo mới cho các đơn đã chọn.
- [ ] Hai đơn có cùng email vẫn có hai thư riêng khi chọn cả hai. Ưu tiên email liên hệ rồi mới dùng email tài khoản. Thiếu cả hai hiển thị cảnh báo. Email giao dịch vẫn gửi theo quy tắc hiện có.
- [ ] Với đơn do nhân viên tạo chưa liên kết tài khoản, người đặt vẫn nhận được thư điều hành tại email liên hệ. Thư nhắc bổ sung hướng dẫn liên hệ nhân viên. Đăng nhập bằng email trùng với địa chỉ nhận thư không tự cấp quyền xem đơn.
- [ ] Sửa tiêu đề và nội dung của một đơn, gửi cùng một đơn dùng mẫu, rồi kiểm tra mỗi người nhận nhận đúng nội dung. Thử lại sau mất phản hồi không nhân đôi thư. Gửi lại đơn thất bại giữ nội dung đã soạn và không gửi lại cho các đơn đã thành công.
- [ ] Thư nhắc bổ sung ghi đúng số người còn thiếu. Liên kết tới đúng đơn khi khách còn quyền sửa, hướng dẫn liên hệ nhân viên khi không thể tự sửa. Không phát sinh thư nhắc bổ sung tự động.

### Điểm danh, chốt đoàn và mở lại

- [ ] Trước ngày tập trung không bắt đầu được. Từ tối hôm trước, nếu đã bắt đầu tập trung thì khách không tự sửa hành khách hoặc tạo yêu cầu hủy, đổi chuyến. Bắt đầu tập trung không tự đóng bán.
- [ ] Khi đang tập trung và còn mở bán, nhân viên tạo được đơn xác nhận ngay trong ngày nếu còn chỗ và đủ quyền. Danh sách đoàn cập nhật số khách mới và hiển thị họ ở trạng thái Chưa điểm danh.
- [ ] Trên điện thoại, điểm danh từng người, theo nhóm và sửa nhầm đều cập nhật đúng số đếm, người thực hiện và thời gian. Không đánh dấu có mặt cho chỗ trống. Có thể bổ sung nhanh khi có quyền sửa đơn.
- [ ] Đơn đã xác nhận còn nợ có cảnh báo nhưng vẫn điểm danh và chốt đoàn được. Không phát sinh giao dịch thanh toán khi điểm danh.
- [ ] Chuyến tập trung lúc 22:00 còn đơn giữ chỗ đến 23:59 bị chặn xác nhận khởi hành và chỉ rõ đơn cần xử lý. Kiểm tra riêng yêu cầu hủy, đổi đi và đổi đến đang chờ. Sau khi giải quyết hết, nhân viên có thể kiểm tra và chốt lại.
- [ ] Đoàn 30 chỗ, 28 người có mặt, 2 chỗ chưa có tên phải xác nhận 2 người vắng. Quay lại giữ nguyên kết quả. Đồng ý ghi 28 có mặt, 2 vắng, đóng bán và chốt đoàn, không tạo tên giả, hủy đơn hay hoàn tiền.
- [ ] Khi có nhân viên khác sửa danh sách hoặc nhận thêm đơn trong lúc chốt, hệ thống không bỏ sót khách hoặc tự chuyển người mới sang vắng mặt theo xác nhận cũ. Lỗi ghi dữ liệu không để chuyến ở trạng thái đã khởi hành nhưng vẫn mở bán.
- [ ] Sau khi khởi hành, thử mở bán, tạo, hủy, đổi đơn vào hoặc ra, sửa danh sách và số khách từ cả giao diện lẫn API đều bị từ chối. Xem, xuất danh sách, thu nợ và xử lý hoàn tiền hợp lệ vẫn hoạt động.
- [ ] Thiếu quyền hoặc thiếu lý do không mở lại được. Mở lại thành công giữ điểm danh, vẫn đóng bán, không gửi lại thư, không kéo dài hạn sửa đơn. Việc mở bán lại cần thao tác riêng và đủ điều kiện.

### Quyền, lịch sử và báo cáo

- [ ] Kiểm tra từng thao tác theo quyền hiện có tại giao diện và BFF, kể cả truy cập trực tiếp. Nhân viên chỉ có quyền xem không thể xuất Excel hay gửi thư. Khách không lấy được dữ liệu nội bộ hoặc truy cập đơn người khác chỉ vì trùng email.
- [ ] Nhân viên có quyền xem và điểm danh nhưng thiếu quyền sửa đơn vẫn đánh dấu được người đã đủ thông tin. Không thể bổ sung nhanh hoặc thay người bằng màn hình điểm danh hay API.
- [ ] Đối chiếu lịch sử chuyến, lịch sử thông báo và Nhật ký hệ thống theo thời gian, tác nhân, giá trị đã thay đổi, kết quả gửi và lý do mở lại.
- [ ] File Excel mở được, đủ thông tin chuyến, điểm hẹn và các cột hành khách, đúng số chỗ đã xác nhận và kết quả điểm danh tại thời điểm xuất.
- [ ] Nếu hôm nay là 23/12, hai chỉ số tính các ngày khởi hành từ 23/12 đến hết 29/12, kể cả chuyến đóng bán, loại chuyến đã khởi hành và chuyến ngày 30/12. Chuyến chưa có khách không làm tăng chỉ số thiếu điểm hẹn. Đổi kỳ kinh doanh không đổi số liệu. Mở từng chỉ số cho kết quả khớp bộ lọc.

### Hủy chuyến và xử lý từng đơn

- [ ] Chuyến chưa đi dù qua giờ hẹn có thể hủy khi đang mở hoặc đóng bán. Kiểm tra số liệu trước khi xác nhận, thiếu lý do hoặc lời báo khách thì từ chối. Hủy thành công lưu lịch sử, chặn mở lại và chặn hủy lần hai.
- [ ] Thử hủy khi đã đi, khi mở lại điểm danh và sau hoàn thành đều bị chặn. Khi chốt đoàn và hủy đồng thời chỉ một kết quả có hiệu lực. Không nhận đơn mới sau hủy.
- [ ] Cùng chuyến có đơn giữ chỗ chưa thu, miễn phí đã xác nhận, cọc và trả đủ. Chỉ đơn giữ chỗ tự hủy nếu không có yêu cầu trước đó. QR và nhắc cũ dừng, đơn khác giữ lịch sử và có đúng lựa chọn.
- [ ] Kiểm tra yêu cầu hủy, đổi đi, đổi đến đang chờ theo từng dòng của bảng xử lý. Khách đổi ý trước khi xác nhận được, sau xác nhận bị chặn. Xử lý được sau ngày đi cũ mà không gia hạn các đơn thông thường.
- [ ] Khách chỉ chọn cùng tour, nhân viên đổi khác tour được khi khách đồng ý. Hết chỗ hoặc đổi giá lúc xác nhận không làm mất đơn. Đổi thành công giữ mã, lịch sử và chỗ cho cả đoàn trên chuyến mới.
- [ ] Đơn đang giữ 5 triệu đổi sang chuyến 5,5 triệu được giảm 300.000 đồng thì còn thu 200.000 đồng. Nếu đổi sang chuyến 4 triệu thì chờ hoàn 1 triệu. Chuyến thay thế bị hủy trước khi trả khoản đó vẫn chỉ hoàn tổng cộng 5 triệu nếu không có thu thêm.
- [ ] Hủy đơn đã thu 10 triệu và hoàn trước 2 triệu thì chỉ còn hoàn 8 triệu. Hoàn nhiều lần, hết hạn vẫn trả tiếp được. Không tạo lệnh chuyển tiền. Hủy phiếu sai hoặc nhận tiền muộn mở lại đúng tiến độ, không khôi phục chuyến.
- [ ] Mỗi đơn nhận đúng nội dung, không lộ số tiền cho email liên hệ khác chủ đơn. Thiếu email hoặc gửi thất bại hiện việc cần liên hệ. Gửi lại thư lỗi và phân công hàng loạt được, không xử lý tiền hàng loạt.
- [ ] Hai màn hình khớp người phụ trách, lịch hẹn và tiến độ. Kiểm tra trước và sau 48 giờ, sau 7 ngày và hạn hoàn xác nhận thứ Năm đến hết thứ Ba tuần sau. Trả một phần không lùi hạn. Không tự kết thúc khi khách im lặng.

### Kết thúc chuyến và công việc sau chuyến

- [ ] Quá ngày về chỉ cảnh báo. Chặn xác nhận khi chưa khởi hành, đã hủy, đã hoàn thành hoặc còn khách chưa an toàn. Về khác ngày cần lý do. Cắt điểm tham quan nhưng về đúng ngày vẫn ghi thay đổi chương trình.
- [ ] Đối chiếu số tham gia và vắng mặt mà không điểm danh lần hai. Lưu riêng giờ kết thúc thực tế và thời điểm nhân viên xác nhận. Không tạo việc hoặc gửi thư khi kết chuyến thất bại.
- [ ] Kiểm tra từng điều kiện chặn trong bảng, gồm tiền mặt chưa lập phiếu, khoản thiếu chưa được quản lý xác nhận và việc thiếu người hoặc hạn. Khi đủ thông tin, cho phép kết thúc dù còn nợ, chờ hoàn, cần đối soát hoặc chưa có hóa đơn nhà xe.
- [ ] Đơn đã thu đủ 5 triệu giảm 500.000 đồng sau chuyến thì hoàn được đúng 500.000 đồng. Phụ thu đã thống nhất làm tăng khoản cần thu. Khoản tranh chấp chỉ tạo việc. Lịch sử ghi lý do, trước và sau, giữ nguyên hành khách.
- [ ] Thu đủ, hoàn đủ hoặc đối soát xong tự đóng đúng việc. Hủy phiếu phát sinh lại nợ thì việc mở lại. Thêm khiếu nại sau ngày về cập nhật danh sách cá nhân và tổng hợp, chuyến vẫn hoàn thành.
- [ ] Từ chối người giữ tiền tự xác nhận nộp và từ chối hoàn tất khoản nội bộ thiếu chứng từ. Kiểm tra việc chi hộ, tạm ứng và trả nhà cung cấp không làm thay đổi Thực thu. Khiếu nại có kết quả được đóng không cần tệp.
- [ ] Mở lại phải có lý do, vẫn đóng bán, không mất lịch sử và không nhân đôi việc hoặc thư khi xác nhận lại. Chỉ đơn có người tham gia nhận thư cảm ơn. Trang khách phản ánh trạng thái thực tế, dữ liệu cũ vẫn theo lịch trình.
- [ ] Bảng quyền vẫn có bốn cột. Thử phiên chỉ Xem, phiên Sửa điều hành thiếu quyền đơn và tài chính, phiên có quyền tương ứng và khách khác chủ đơn. Kiểm tra cả truy cập trực tiếp, dữ liệu tiền, chứng từ và thao tác sau chuyến.

## Ngoài phạm vi

Nhiều điểm đón trên một chuyến, thu thập CCCD hoặc hộ chiếu, điểm danh bằng QR, nhập danh sách từ Excel, tự động hủy đơn hoặc hoàn tiền do vắng mặt, điểm danh lại toàn đoàn khi về.

Không tích hợp chuyển tiền tự động, lưu tài khoản ngân hàng khách, gửi SMS hoặc Zalo, giữ chỗ tạm khi cân nhắc đổi, tính lịch nghỉ lễ, khảo sát hoặc đánh giá tour. Chưa xây dựng danh mục nhà cung cấp, sổ quỹ, kế toán, quyết toán đầy đủ, báo cáo lợi nhuận hay quản lý công việc chung. Giữ nguyên mô hình phân quyền.

## Lưu ý khi tích hợp

- Màn hình đơn của khách hiện lấy điểm hẹn từ nội dung hành trình. Khi áp dụng spec này, dùng điểm hẹn của chuyến trên cả chi tiết đơn và email điều hành. Giữ nguyên lịch trình giới thiệu của hành trình.
- Luồng lưu danh sách của nhân viên hiện cấp lại định danh cho từng người. Cần giữ định danh qua những lần lưu trước khi dùng kết quả điểm danh để chốt đoàn.
- Thư giao dịch hiện yêu cầu tài khoản sở hữu đơn. Thư điều hành có thể gửi tới email liên hệ trên đơn thủ công chưa liên kết tài khoản. Hai loại thư dùng chung cơ chế chống trùng nhưng có quy tắc chọn người nhận riêng.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi trong phạm vi đã thống nhất.
