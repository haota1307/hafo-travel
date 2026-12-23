# Điều hành khởi hành

Status: ready-for-agent

## Mục tiêu và phạm vi

### Vấn đề

Nhân viên đang theo dõi hành khách theo từng đơn. Trước giờ đi, họ cần biết cả chuyến có bao nhiêu người, ai còn thiếu thông tin, ai đã được báo giờ hẹn và ai thực sự có mặt. Nội dung giới thiệu hành trình có thể khác với điểm hẹn của từng chuyến.

### Giải pháp

Mỗi chuyến trong [Lịch khởi hành](tours-and-departures.md) có một màn hình điều hành. Nhân viên chuẩn bị [danh sách đoàn](../GLOSSARY.md#điều-hành-khởi-hành), thông báo cho người đặt tour, điểm danh trên điện thoại và chốt đoàn khi khởi hành. Khách xem thông tin tập trung của chuyến trong chi tiết đơn của mình.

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
36. Là quản trị viên, tôi muốn phân quyền riêng cho từng thao tác điều hành để nhân viên chỉ sử dụng các chức năng được giao.

## Hành vi mong muốn

### Tìm chuyến và phân công

- Đặt **Điều hành khởi hành** ngay dưới **Lịch khởi hành** trên Dashboard. Lịch khởi hành hiển thị trạng thái điều hành và có thao tác **Điều hành** để mở đúng chuyến.
- Mặc định liệt kê từ hôm nay theo giờ Việt Nam, ngày gần nhất trước. Tìm theo mã chuyến hoặc hành trình. Thanh công cụ có bốn bộ lọc chính gồm ngày khởi hành, trạng thái điều hành, người phụ trách và **Cần xử lý**. Bộ lọc **Cần xử lý** nhóm chuyến thiếu thông tin tập trung và chuyến có hành khách thiếu thông tin. Chọn ngày trong quá khứ hoặc trạng thái **Đã khởi hành** để tra cứu các chuyến cũ.
- Mỗi dòng hiển thị mã chuyến, hành trình, ngày khởi hành, số khách đã xác nhận trên sức chứa, số người đủ thông tin và số người có mặt trên tổng số khách đã xác nhận, giờ tập trung, người phụ trách và trạng thái điều hành.
- Mỗi chuyến có tối đa một nhân viên phụ trách chính. Cho phép để trống, thay đổi hoặc bỏ phân công. Chỉ chọn nhân viên nội bộ đang hoạt động có quyền xem Điều hành khởi hành. Phân công không cấp quyền và không hạn chế nhân viên khác đã có quyền.
- Chi tiết chuyến mở trong sheet bên phải và hiển thị số khách, số người thiếu thông tin, có mặt, chưa điểm danh và vắng mặt. Nhân viên có thể mở **Hành khách**, **Điểm danh**, **Lịch sử thông báo** và **Lịch sử** ngay tại chuyến. Khi đóng sheet, danh sách giữ bộ lọc và trang đang xem.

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

- **Gửi thủ công.** Chọn toàn bộ đoàn hoặc một số đơn. Xem trước mẫu có thông tin chuyến, người đặt, thời gian và địa điểm phù hợp với loại thư. Cho phép thêm lời nhắn. Hiển thị số đơn gửi được, số đơn thiếu email và cảnh báo đơn đã gửi cùng nội dung trước khi xác nhận.
- **Nhắc bù.** Nếu đã qua mốc 24 giờ nhưng chưa tới giờ tập trung, gửi ngay khi đơn được xác nhận, chuyển đến chuyến mới hoặc khi chuyến vừa đủ thông tin. Tạm dừng nhắc tự động khi có yêu cầu hủy hoặc đổi chuyến đang chờ. Kiểm tra lại khi khách rút yêu cầu hoặc nhân viên từ chối. Nếu còn đủ điều kiện và chưa nhắc, gửi bù trong khoảng thời gian trên.
- **Đổi lịch hẹn.** Tính lại mốc nhắc cho đơn chưa được nhắc. Đơn đã được nhắc không tự nhận thêm thư nhắc chỉ vì giờ hẹn thay đổi. Hủy thư đang chờ có nội dung cũ. Kiểm tra lại chuyến, đơn, địa chỉ nhận và nội dung ngay trước khi gửi. Không gửi nhắc tự động từ giờ tập trung trở đi hoặc khi chuyến đã khởi hành.
- **Theo dõi.** Lịch sử thông báo cho biết loại thư, mã đơn, người nhận, thời gian, người gửi hoặc hệ thống và kết quả. Phân biệt chờ gửi, đã gửi, thất bại và thư bị hủy do thông tin cũ. Đã gửi nghĩa là nhà cung cấp tiếp nhận thư. Cho phép gửi lại các thư thất bại sau khi kiểm tra điều kiện hiện tại.

### Điểm danh và khởi hành

Nhân viên chủ động chuyển trạng thái. Thời điểm bắt đầu tập trung là lúc nhân viên thực hiện thao tác, có thể khác giờ hẹn ghi trong thư.

| Thao tác                                   | Chuẩn bị          | Đang tập trung | Đã khởi hành                 |
| ------------------------------------------ | ----------------- | -------------- | ---------------------------- |
| Xem, tra cứu lịch sử và xuất Excel         | Có                | Có             | Có                           |
| Cập nhật hành khách theo hạn sửa đơn       | Có                | Có             | Không                        |
| Cập nhật điểm hẹn, gửi thông báo           | Có                | Có             | Không                        |
| Bắt đầu tập trung                          | Từ ngày tập trung | Không          | Không                        |
| Điểm danh, sửa kết quả, xác nhận khởi hành | Không             | Có             | Không                        |
| Mở lại chuyến để điểm danh                 | Không             | Không          | Có, cần quyền riêng và lý do |

1. **Bắt đầu tập trung.** Chuyến chuyển sang **Đang tập trung**. Không tự đóng bán. Có thể nhận thêm khách nếu còn chỗ và đáp ứng điều kiện đặt tour. Từ lúc này, khách không tự sửa danh sách hành khách hoặc gửi yêu cầu hủy, đổi chuyến mới, kể cả khi tập trung tối hôm trước. Hướng dẫn khách liên hệ nhân viên. Các giới hạn sớm hơn của [đơn khách hàng](customer-bookings.md) vẫn áp dụng.
2. **Điểm danh.** Trên điện thoại hoặc máy tính, đánh dấu từng người hoặc cả nhóm cùng đơn. Mỗi người có một kết quả **Chưa điểm danh**, **Có mặt** hoặc **Vắng mặt**. Cho phép sửa khi nhầm. Khi còn chỗ chưa có tên, yêu cầu bổ sung họ tên và nhóm tuổi trước khi đánh dấu có mặt, kể cả khi điểm danh theo nhóm. Ghi người thao tác và thời gian.
3. **Kiểm tra trước khi khởi hành.** Chặn xác nhận nếu còn đơn chờ thanh toán đang giữ chỗ hoặc yêu cầu hủy, đổi chuyến đang chờ liên quan đến chuyến. Kiểm tra cả chuyến hiện tại và chuyến được đề nghị chuyển đến. Hiển thị danh sách cần xử lý để nhân viên có quyền xác nhận hoặc hủy đơn, giải quyết yêu cầu rồi kiểm tra lại. Đơn đã xác nhận còn nợ không phải đơn đang giữ chỗ.
4. **Chốt đoàn.** Nếu còn người chưa điểm danh, hiển thị số lượng, gồm cả chỗ chưa bổ sung tên. Yêu cầu nhân viên xác nhận chuyển toàn bộ số này thành **Vắng mặt**. Nếu nhân viên quay lại, giữ nguyên mọi kết quả. Khi xác nhận thành công, chốt danh sách, chuyển sang **Đã khởi hành** và đóng bán cùng lúc. Vắng mặt không tự hủy đơn, trả chỗ hoặc hoàn tiền.
5. **Sau khi khởi hành.** Chặn mở bán, tạo đơn, đổi chuyến vào hoặc ra, thay đổi số lượng hoặc danh sách hành khách và hủy đơn từ mọi màn hình. Vẫn cho xem, xuất Excel, thu phần còn thiếu và xử lý hoàn tiền theo quy định hiện có.
6. **Mở lại.** Bắt buộc nhập lý do. Chuyến trở về **Đang tập trung**, giữ kết quả điểm danh và trạng thái đóng bán. Không tự gửi lại thư. Chỉ mở bán khi nhân viên có quyền chủ động thực hiện và chuyến đủ điều kiện. Mở lại không gia hạn thời gian sửa đơn.

### Lịch sử, xuất Excel và Tổng quan

- **Lịch sử** của chuyến ghi thời gian, tác nhân, phân công, thay đổi thông tin tập trung cùng giá trị cũ và mới, bắt đầu tập trung, điểm danh và sửa kết quả, gửi thư và kết quả gửi, xác nhận khởi hành, mở lại và lý do. Tích hợp với Nhật ký hệ thống.
- **Xuất Excel** gồm thông tin chuyến, thông tin tập trung và danh sách đoàn. Mỗi dòng có mã đơn, họ tên, ngày sinh, nhóm tuổi, giới tính, số điện thoại, ghi chú và trạng thái điểm danh. Giữ cả các chỗ chưa bổ sung thông tin.
- **Tổng quan** tính các chuyến khởi hành trong 7 ngày gồm hôm nay và 6 ngày kế tiếp theo giờ Việt Nam, độc lập với kỳ thống kê kinh doanh. Tính cả chuyến đóng bán, loại chuyến đã khởi hành. Mỗi chỉ số mở danh sách Điều hành khởi hành với cùng khoảng ngày và điều kiện lọc.
  - **Chuyến thiếu thông tin tập trung** chỉ tính chuyến có ít nhất một đơn đã xác nhận và còn thiếu ngày, giờ, tên địa điểm hoặc địa chỉ. Mỗi chuyến chỉ tính một lần dù thiếu nhiều trường.
  - **Hành khách thiếu thông tin** cộng số người chưa đủ họ tên và nhóm tuổi trên các đơn đã xác nhận, kể cả chỗ chưa nhập tên.

## Quyền và contract liên quan

### Phân quyền

Thêm một dòng **Điều hành khởi hành** theo [quy ước phân quyền Dashboard](dashboard-permissions.md). Kiểm tra riêng từng thao tác tại BFF và chỉ hiển thị chức năng được cấp trên giao diện. Áp dụng cùng quyền khi vào từ Lịch khởi hành, Tổng quan hoặc chi tiết đơn.

| Quyền                              | Phạm vi                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------- |
| Xem                                | Mở trang, đọc chuyến, danh sách đoàn, lịch sử và hai chỉ số điều hành.      |
| Sửa                                | Cập nhật thông tin tập trung, phân công hoặc bỏ phân công.                  |
| Điểm danh                          | Bắt đầu tập trung, ghi nhận và sửa kết quả.                                 |
| Gửi thông báo                      | Gửi thủ công và gửi lại thư thất bại.                                       |
| Xác nhận khởi hành                 | Chốt danh sách và đóng bán khi xác nhận khởi hành.                          |
| Mở lại chuyến                      | Đưa chuyến đã khởi hành về đang tập trung, kèm lý do.                       |
| Xuất Excel                         | Tải danh sách đoàn.                                                         |
| Sửa đơn hiện có (`booking.update`) | Bổ sung, sửa, xóa hoặc thay hành khách, kể cả khi nhập nhanh lúc điểm danh. |

Giữ quyền hiện có cho xác nhận đơn, hủy đơn, đổi chuyến, mở bán và xử lý tài chính. Quyền điểm danh không cấp quyền sửa đơn. Khách chỉ đọc thông tin tập trung qua đơn của mình. Phản hồi cho khách không chứa danh sách đoàn, kết quả điểm danh, lịch sử điều hành hoặc ghi chú nội bộ. Email nhận thông báo không cấp quyền truy cập đơn.

### Quyết định triển khai và tính nhất quán

- Dashboard và trang khách gọi BFF qua HTTP. BFF kiểm tra phiên và quyền, chuyển yêu cầu qua gRPC. Booking quản lý thông tin điều hành theo chuyến, tham chiếu nhân viên nội bộ từ Identity và dùng danh sách hành khách trên đơn làm nguồn chung.
- **Định danh hành khách.** Cả trang khách và Dashboard dùng cùng định danh khi đọc và lưu lại người đã có trên đơn. Booking kiểm tra định danh thuộc đúng đơn và chỉ xuất hiện một lần trong danh sách gửi lên. Giữ mã đã có, cấp mã ổn định cho người trên đơn cũ còn thiếu mã. Người được thêm hoặc thay thế nhận mã riêng. Không dùng họ tên hay thứ tự dòng để ghép kết quả điểm danh.
- **Kết quả điểm danh.** Gắn kết quả với đúng hành khách trong chuyến đang tham gia. Khi đổi chuyến, giữ lịch sử ở chuyến cũ và bắt đầu lại ở chuyến mới. Khi xóa, thay người hoặc hủy đơn, vẫn tra cứu được lịch sử trước thay đổi. Chỗ chưa có tên vẫn được tính theo đơn và nhóm tuổi khi chốt vắng mặt.
- Danh sách và chi tiết trả số liệu theo cùng điều kiện lọc. Lịch khởi hành trả trạng thái điều hành. Chi tiết đơn trả thông tin tập trung theo chuyến hiện tại và chỉ trả kết quả điểm danh cho nhân viên có quyền. Tổng quan áp dụng [quyền xem từng chỉ số](dashboard-overview.md).
- Booking kiểm tra lại trạng thái chuyến, danh sách đoàn, chỗ đang giữ và yêu cầu đang chờ lúc ghi. Nếu dữ liệu thay đổi làm sai điều kiện hoặc thay đổi nhóm sắp bị đánh dấu vắng, báo nhân viên kiểm tra lại trước khi chốt. Không lưu một phần kết quả điểm danh, trạng thái chuyến hoặc trạng thái bán khi xác nhận thất bại. Cùng quy tắc áp dụng khi thao tác đồng thời từ Đơn đặt tour, Lịch khởi hành và trang khách.
- Booking xác định đơn đủ điều kiện và chuyển thư qua Notification. Dùng [cơ chế thử lại và chống trùng](retry-and-outbox.md) để một lần gửi bị mất phản hồi không tạo thêm thư. Phân biệt lần thử lại với thao tác gửi mới có chủ đích. Lưu thay đổi và sự kiện nhật ký cùng giao dịch theo [quyết định về Nhật ký hệ thống](../adr/0008-system-audit-logs.md).

## Cách nghiệm thu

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
- [ ] Xem trước, thêm lời nhắn, chọn một số đơn hoặc cả đoàn và cảnh báo trùng nội dung hoạt động đúng. Thử lại sau mất phản hồi không nhân đôi thư. Gửi lại đơn thất bại không gửi lại cho các đơn đã thành công.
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

- [ ] Kiểm tra từng quyền riêng tại giao diện và BFF, kể cả truy cập trực tiếp. Nhân viên chỉ có quyền xem không thể xuất Excel hay gửi thư. Khách không lấy được dữ liệu nội bộ hoặc truy cập đơn người khác chỉ vì trùng email.
- [ ] Nhân viên có quyền xem và điểm danh nhưng thiếu quyền sửa đơn vẫn đánh dấu được người đã đủ thông tin. Không thể bổ sung nhanh hoặc thay người bằng màn hình điểm danh hay API.
- [ ] Đối chiếu lịch sử chuyến, lịch sử thông báo và Nhật ký hệ thống theo thời gian, tác nhân, giá trị đã thay đổi, kết quả gửi và lý do mở lại.
- [ ] File Excel mở được, đủ thông tin chuyến, điểm hẹn và các cột hành khách, đúng số chỗ đã xác nhận và kết quả điểm danh tại thời điểm xuất.
- [ ] Nếu hôm nay là 23/12, hai chỉ số tính các ngày khởi hành từ 23/12 đến hết 29/12, kể cả chuyến đóng bán, loại chuyến đã khởi hành và chuyến ngày 30/12. Chuyến chưa có khách không làm tăng chỉ số thiếu điểm hẹn. Đổi kỳ kinh doanh không đổi số liệu. Mở từng chỉ số cho kết quả khớp bộ lọc.

## Ngoài phạm vi

Nhiều điểm đón trên một chuyến, thu thập CCCD hoặc hộ chiếu, điểm danh bằng QR, nhập danh sách từ Excel, tự động hủy đơn hoặc hoàn tiền do vắng mặt và quản lý đoàn sau khi khởi hành.

## Lưu ý khi tích hợp

- Màn hình đơn của khách hiện lấy điểm hẹn từ nội dung hành trình. Khi áp dụng spec này, dùng điểm hẹn của chuyến trên cả chi tiết đơn và email điều hành. Giữ nguyên lịch trình giới thiệu của hành trình.
- Luồng lưu danh sách của nhân viên hiện cấp lại định danh cho từng người. Cần giữ định danh qua những lần lưu trước khi dùng kết quả điểm danh để chốt đoàn.
- Thư giao dịch hiện yêu cầu tài khoản sở hữu đơn. Thư điều hành có thể gửi tới email liên hệ trên đơn thủ công chưa liên kết tài khoản. Hai loại thư dùng chung cơ chế chống trùng nhưng có quy tắc chọn người nhận riêng.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi trong phạm vi đã thống nhất.
