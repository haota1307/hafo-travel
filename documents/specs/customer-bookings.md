# Đặt tour, thanh toán và quản lý đơn của khách hàng

Status: ready-for-agent

## Mục tiêu và phạm vi

### Vấn đề

Khách đang xem một chuyến phù hợp vẫn phải nhờ nhân viên tạo đơn và hỗ trợ thu tiền. Sau khi chuyển khoản, khách thiếu nơi kiểm tra chỗ đã được xác nhận chưa, còn phải trả bao nhiêu và cách xử lý nếu đã bị trừ tiền mà đơn vẫn đang chờ. Khi đặt hộ cả đoàn, khách còn cần bổ sung hành khách, đổi lịch hoặc hủy đơn.

### Giải pháp

Khách tự đặt tour từ trang chi tiết, thanh toán qua QR SePay và quản lý đơn trong mục **Tour đã đặt** của [trang tài khoản](customer-account.md). Giao diện theo website công khai, hỗ trợ tiếng Việt, tiếng Anh và thiết bị di động.

## Câu chuyện người dùng

1. Là khách xem tour, tôi muốn chọn lịch và số khách trước khi đăng nhập để biết chuyến có phù hợp với đoàn.
2. Là khách chưa đăng nhập, tôi muốn quay lại đúng lựa chọn sau khi đăng nhập để không phải nhập lại.
3. Là người đặt tour, tôi muốn xem giá theo số người lớn, trẻ em và em bé để kiểm tra tổng chi phí trước khi giữ chỗ.
4. Là người đặt cho đoàn lớn, tôi muốn biết cách liên hệ tư vấn khi vượt giới hạn online để tìm chuyến phù hợp cho cả đoàn.
5. Là người đặt tour, tôi muốn dùng thông tin liên hệ khác với hồ sơ để đặt hộ mà vẫn quản lý được đơn.
6. Là người đặt tour, tôi muốn gửi yêu cầu đặc biệt và bổ sung danh sách hành khách sau để giữ chỗ khi chưa đủ thông tin.
7. Là người đặt tour, tôi muốn xem lại giá mới hoặc số chỗ còn lại nếu chuyến thay đổi để quyết định lại trước khi tạo đơn.
8. Là người đặt tour, tôi muốn mở lại đơn chờ cùng chuyến để tránh vô tình giữ chỗ hai lần.
9. Là người đặt tour, tôi muốn được cảnh báo nếu đã có đơn xác nhận cùng chuyến để chủ động đặt thêm cho đoàn khác.
10. Là khách đặt tour miễn phí, tôi muốn nhận xác nhận ngay để biết chỗ đã được giữ mà không cần chuyển khoản.
11. Là người đặt tour, tôi muốn biết chính xác giờ hết hạn giữ chỗ để kịp thanh toán trước khi chỗ được trả lại.
12. Là khách thanh toán, tôi muốn chọn cọc 30% hoặc trả toàn bộ để chủ động số tiền trả trước.
13. Là khách thanh toán, tôi muốn xem khoản cần trả và số dư dự kiến để kiểm tra số tiền trước khi chuyển.
14. Là khách dùng điện thoại, tôi muốn tải ảnh QR hoặc sao chép từng thông tin chuyển khoản để thanh toán trên cùng thiết bị.
15. Là khách thanh toán, tôi muốn phân biệt hạn QR với hạn giữ chỗ để biết khi nào có thể xin mã mới.
16. Là khách thanh toán, tôi muốn mở lại QR còn hạn hoặc cấp lại mã đã hết hạn để tiếp tục thanh toán đúng khoản.
17. Là khách chưa chuyển tiền, tôi muốn đổi từ đặt cọc sang trả toàn bộ để thanh toán một lần theo lựa chọn mới.
18. Là khách được nhân viên đặt hộ, tôi muốn thanh toán theo yêu cầu đã thỏa thuận để giữ đúng mức cọc và thời hạn riêng.
19. Là khách được nhân viên đặt hộ, tôi muốn trả toàn bộ khi chưa có yêu cầu thu để hoàn tất thanh toán mà không phải chờ lập mã.
20. Là khách vừa chuyển khoản, tôi muốn xem kết quả tự cập nhật hoặc tự kiểm tra để biết khi nào có thể mở đơn đã xác nhận.
21. Là khách đã cọc, tôi muốn trả hết số dư từ chi tiết đơn để hoàn thành nghĩa vụ thanh toán.
22. Là khách còn nợ sau hạn, tôi muốn xem cảnh báo và tiếp tục trả trên đơn còn hiệu lực để hoàn tất khoản thiếu mà vẫn giữ chỗ đã xác nhận.
23. Là khách đã bị trừ tiền, tôi muốn biết cách liên hệ khi giao dịch cần kiểm tra để tránh chuyển tiền lần hai.
24. Là khách có đơn hết hạn, tôi muốn nhận hướng dẫn xác minh nếu tiền về muộn để cung cấp đúng mã đơn cho nhân viên.
25. Là chủ tài khoản, tôi muốn xem cả đơn tự đặt và đơn được nhân viên liên kết để quản lý các chuyến đi tại một nơi.
26. Là chủ tài khoản, tôi muốn giới hạn truy cập theo tài khoản liên kết để giữ riêng tư dữ liệu của đoàn dù trùng thông tin liên hệ.
27. Là chủ tài khoản, tôi muốn lọc thẻ đơn theo tình trạng và thời gian chuyến đi để tìm nhanh đơn cần xử lý.
28. Là người đặt tour, tôi muốn xem lịch trình và điểm tập trung để chuẩn bị cho chuyến đi.
29. Là người đặt tour, tôi muốn xem chi phí, lịch sử giao dịch và thay đổi của đơn để đối chiếu số tiền còn phải thu.
30. Là người đặt tour, tôi muốn sửa thông tin liên hệ trước hạn để nhân viên liên lạc đúng người.
31. Là người đặt tour, tôi muốn xem tiến độ và cập nhật từng hành khách theo nhóm tuổi để hoàn tất danh sách mà không đổi số chỗ.
32. Là người đặt cùng đi, tôi muốn sao chép thông tin của mình vào danh sách để không phải khai lại.
33. Là khách chưa trả tiền và đang giữ chỗ, tôi muốn xác nhận hủy trực tiếp kèm lý do để trả lại chỗ khi không còn nhu cầu.
34. Là khách có đơn đã xác nhận hoặc đã thu tiền, tôi muốn gửi yêu cầu hủy và xem hướng dẫn hoàn tiền để biết việc nào cần nhân viên xử lý.
35. Là khách có đơn đã xác nhận, tôi muốn chọn lịch khác cùng tour và xem chênh lệch để quyết định trước khi đề nghị đổi.
36. Là người gửi yêu cầu, tôi muốn theo dõi và rút yêu cầu đang chờ để giữ chuyến cũ khi thay đổi ý định.
37. Là người gửi yêu cầu, tôi muốn biết các thao tác tạm khóa và thời điểm yêu cầu hết hạn để tránh thanh toán theo thông tin sắp thay đổi.
38. Là nhân viên điều hành, tôi muốn xem số lượng và lọc đơn có yêu cầu để ưu tiên các đơn cần xử lý.
39. Là nhân viên được cấp quyền, tôi muốn kiểm tra chỗ, giá và tình trạng đơn trước khi duyệt để tránh đổi sang chuyến hết chỗ hoặc sai giá.
40. Là nhân viên được cấp quyền, tôi muốn ghi lý do chấp nhận hoặc từ chối để giải thích kết quả cho khách.
41. Là khách đổi chuyến thành công, tôi muốn giữ mã đơn và lịch sử thu tiền để biết khoản cần trả thêm hoặc khoản thừa.
42. Là nhân viên phụ trách thanh toán, tôi muốn nhận cảnh báo quá hạn và tra được tiền về sau khi đơn hủy để xử lý công nợ mà không tự khôi phục đơn.
43. Là chủ tài khoản, tôi muốn nhận email kết quả kèm liên kết đúng đơn để kiểm tra thay đổi mà không nhận thư trùng.
44. Là chủ tài khoản, tôi muốn nhận nhắc nhở đúng hạn khi còn cần trả tiền để không bỏ lỡ hạn giữ chỗ và hạn trả số dư.
45. Là khách dùng điện thoại, tôi muốn xem tổng tiền và thao tác tiếp theo trong khi nhập liệu để hoàn tất đặt tour trên màn hình nhỏ.
46. Là khách dùng website, tôi muốn theo dõi tiến trình, trạng thái tải và lỗi bằng tiếng Việt hoặc tiếng Anh để biết bước tiếp theo khi gặp sự cố.

## Hành vi mong muốn

### Giao diện đặt tour

- Trang chi tiết tour có khung chọn chuyến, số khách và giá. Trang đặt tour hiển thị tiến trình ba bước theo nhận diện website công khai.
- Trên máy tính, đặt biểu mẫu bên trái và cố định tóm tắt đơn bên phải. Trên điện thoại, dùng một cột với thanh tổng tiền và nút tiếp tục cố định phía dưới. Ưu tiên khả năng đọc QR và sao chép thông tin trên màn hình nhỏ.
- Hiển thị rõ khi đang tải, chưa có đơn, lỗi kết nối, hết chỗ, hết hạn và thanh toán thành công.

### Đặt tour và thanh toán

1. **Chọn chuyến.** Khách chọn lịch khởi hành và số người lớn, trẻ em, em bé. Mỗi đơn online cần ít nhất một người lớn và tối đa 10 hành khách, tính cả em bé. Đoàn lớn hơn được hướng dẫn liên hệ tư vấn. Khi chuyển sang bước 2, khách chưa đăng nhập phải đăng nhập và được giữ nguyên lựa chọn.
2. **Thông tin đặt tour.** Điền sẵn họ tên, số điện thoại và email từ tài khoản. Cả ba trường đều bắt buộc và cho phép sửa riêng trên đơn, không thay đổi hồ sơ hoặc tài khoản liên kết. Khách có thể nhập yêu cầu đặc biệt và bổ sung danh sách hành khách sau. Người đặt có thể không đi cùng đoàn. Khách kiểm tra chi phí, chọn đặt cọc 30% hoặc trả toàn bộ và xác nhận tạo đơn. Chỉ khi tạo đơn thành công mới giữ chỗ và chốt giá.
3. **Thanh toán.** Hiển thị QR chuyển khoản qua [SePay](online-payment.md), đếm ngược và tự cập nhật kết quả. Sau khi đặt cọc, khách có thể quay lại chi tiết đơn để trả phần còn lại. Đơn có tổng giá trị 0 đồng được xác nhận ngay nếu đủ chỗ, bỏ qua bước thanh toán và hiển thị kết quả thành công.

### Kiểm tra khi tạo đơn và giữ chỗ

- Kiểm tra lại giá và số chỗ ngay trước khi tạo đơn. Giá thay đổi thì hiển thị giá mới và yêu cầu xác nhận lại. Thiếu chỗ thì báo số chỗ còn lại và cho điều chỉnh số khách hoặc chọn chuyến khác.
- Với cùng tài khoản và chuyến, nếu đã có đơn chờ thanh toán còn hạn, hướng khách tiếp tục thanh toán đơn đó và không tạo thêm đơn chờ. Nếu chỉ có đơn đã xác nhận, cảnh báo và cho phép chủ động đặt thêm. Bỏ qua đơn đã hủy khi kiểm tra trùng.
- Đơn online chờ thanh toán giữ chỗ 30 phút kể từ khi tạo, tối đa đến 23:59 ngày trước ngày khởi hành theo giờ Việt Nam. Theo quy tắc Booking hiện có, khi hết hạn giữ chỗ, đơn vẫn ở trạng thái chờ sẽ tự hủy và trả chỗ. Quy tắc này không áp dụng cho đơn đã xác nhận còn nợ tiền. Trong ngày khởi hành, hướng khách liên hệ nhân viên. Đơn nhân viên tạo vẫn mặc định giữ chỗ 24 giờ theo quy định hiện có.

### Thanh toán qua QR

- Hiển thị mã đơn, tên tour, ngày khởi hành, tổng giá trị, khoản cần trả lần này và số dư dự kiến sau khi trả. Cho tải ảnh QR và sao chép riêng ngân hàng, chủ tài khoản, số tài khoản, số tiền và nội dung chuyển khoản.
- QR khách tự tạo có hiệu lực 15 phút, tối đa đến hạn giữ chỗ nếu đơn đang chờ thanh toán. Hiển thị riêng thời gian còn lại của QR và của chỗ đang giữ. Khi mở lại, dùng đúng mã còn hạn. Nếu QR hết hạn nhưng đơn còn hiệu lực và khoản chưa thu vẫn mở, cho cấp mã mới cho cùng khoản, giữ nguyên hạn giữ chỗ.
- Khi khách đổi từ cọc sang trả toàn bộ, hướng dẫn kiểm tra kết quả trước nếu đã chuyển tiền. Sau khi khách xác nhận đổi và khoản cũ vẫn chưa thu, đóng khoản cũ, tạo QR mới và cảnh báo không dùng mã cũ.
- Với đơn nhân viên tạo hộ đã liên kết, khách thanh toán theo yêu cầu nhân viên đã lập. Giữ nguyên số tiền và thời hạn đã thỏa thuận, kể cả mức cọc khác 30%. Nếu nhân viên chưa lập yêu cầu, khách có thể tự trả toàn bộ số tiền còn thiếu hoặc liên hệ nhân viên để lập khoản cọc riêng.
- Khi đang chờ thanh toán, trình duyệt mở kết nối SSE để nhận thông báo thay đổi và đọc lại trạng thái. Nếu kết nối gián đoạn, trang kiểm tra mỗi 5 giây cho đến khi kết nối lại. Khách có thể kiểm tra ngay bằng nút bấm. Khi thành công, tự chuyển sang màn hình kết quả có nút **Xem đơn đặt tour**.
- Sau khi cọc, khách tự trả toàn bộ số dư trong một lần. Nhân viên vẫn có thể thu nhiều đợt. Hạn thanh toán phần còn lại là 23:59 ngày liền trước ngày khởi hành theo giờ Việt Nam. Nếu quá hạn còn thiếu tiền, cảnh báo khách và nhân viên, giữ nguyên đơn đã xác nhận và tiếp tục cho thanh toán khi đơn còn hiệu lực, trừ lúc chờ xử lý yêu cầu hủy hoặc đổi chuyến.

### Giao dịch cần kiểm tra

- Khi sai số tiền hoặc nội dung chuyển khoản, không tự xác nhận. Nếu xác định được giao dịch liên quan đến đơn, hiển thị **Giao dịch cần kiểm tra**, mã đơn và hướng dẫn liên hệ hỗ trợ. Nếu đã bị trừ tiền, khách cần kiểm tra trước khi chuyển lại.
- Áp dụng [quy tắc đối soát hiện có](dashboard-payments.md). Nếu ngân hàng ghi nhận đúng hạn nhưng thông báo đến sau khi đơn đã hủy, giữ giao dịch thực nhận để nhân viên xử lý, không tự khôi phục chỗ. Khi xác định được đơn liên quan, hướng dẫn khách liên hệ xác minh.

### Email cho khách

- Notification gửi thư đến email tài khoản sở hữu đơn, kèm liên kết tới chi tiết đơn. Email liên hệ trên đơn dùng cho tư vấn.
- Gửi thư khi tạo đơn chờ thanh toán, đặt cọc thành công, thanh toán đủ, xác nhận đơn miễn phí, hủy đơn, đổi chuyến thành công hoặc có kết quả xử lý yêu cầu. Không gửi thư khi QR hết hạn hoặc được cấp lại.
- Gộp kết quả duyệt và thay đổi đơn trong một thư. Duyệt hủy chỉ gửi xác nhận hủy. Duyệt đổi chuyến chỉ gửi thông tin chuyến mới và chênh lệch giá.
- Khi hết hạn giữ chỗ dẫn đến hủy đơn, gửi một thư nêu rõ lý do, mã đơn và cách liên hệ hỗ trợ nếu khách đã chuyển tiền. Không khẳng định khách chưa chuyển tiền khi giao dịch có thể vẫn đang được xử lý.
- Nhắc trước hạn giữ chỗ 10 phút, trước ngày khởi hành 3 ngày nếu chưa thanh toán đủ và trước hạn trả phần còn lại 24 giờ. Mỗi loại nhắc tối đa một lần khi đủ điều kiện. Bỏ qua đơn đã hủy, đã trả đủ hoặc đang chờ xử lý yêu cầu hủy hay đổi chuyến.
- Bỏ qua mốc nhắc đã qua khi tạo đơn. Thư tạo đơn vẫn ghi hạn giữ chỗ thực tế.

### Tour đã đặt

- Trang tài khoản giữ phần thông tin cá nhân và bổ sung danh sách tất cả đơn liên kết với tài khoản, kể cả đơn do nhân viên tạo hộ.
- Mỗi thẻ hiển thị ảnh, mã đơn, tên tour, ngày đi, số khách, tổng tiền, trạng thái và thao tác phù hợp. Các tab gồm **Tất cả**, **Chờ thanh toán**, **Sắp khởi hành**, **Đang diễn ra**, **Đã hoàn thành** và **Đã hủy**. Đơn hết hạn giữ chỗ nằm trong **Đã hủy**. Ba tab theo lịch trình phân loại đơn đã xác nhận theo thời điểm trước, trong và sau chuyến đi, không thay đổi trạng thái đơn.
- Trang chi tiết riêng hiển thị tổng quan, trạng thái, hạn giữ chỗ nếu có, lịch trình, điểm tập trung, người đặt, hành khách, chi phí, số tiền còn phải thu, lịch sử thanh toán và thay đổi dành cho khách. Khách có thể tiếp tục thanh toán, liên hệ hỗ trợ, yêu cầu đổi chuyến hoặc hủy theo điều kiện của đơn. Không trả về ghi chú nội bộ, thông tin đối soát hoặc lịch sử thao tác nội bộ của nhân viên.
- Dùng lịch trình hiện có của tour. Ngày kết thúc bằng ngày khởi hành cộng số ngày của tour trừ một ngày. Nếu thiếu thời lượng, giữ nhãn **Đã xác nhận** và không tự kết luận chuyến đã hoàn thành. Nếu thiếu điểm tập trung, hiển thị **Sẽ được thông báo trước ngày khởi hành**. Không mở rộng cấu hình quản trị tour.

### Cập nhật thông tin

- Với đơn còn hiệu lực, đến 23:59 ngày trước ngày khởi hành theo giờ Việt Nam, khách được cập nhật hành khách và sửa họ tên, email, số điện thoại người đặt. Lưu lịch sử thay đổi, giữ nguyên tài khoản sở hữu đơn. Sau hạn, hướng dẫn liên hệ nhân viên.
- Hiển thị tiến độ, ví dụ **3/10 hành khách**. Giữ nguyên số lượng từng nhóm tuổi. Mỗi hành khách cần họ tên và nhóm tuổi theo chỗ đã đặt. Ngày sinh, giới tính, số điện thoại và ghi chú là tùy chọn. Chưa thu thập CCCD hoặc hộ chiếu. Nút **Tôi cũng tham gia chuyến đi** sao chép thông tin người đặt.

### Hủy đơn và đổi chuyến

- Chỉ hủy trực tiếp đơn chờ thanh toán chưa thu tiền. Khách chọn lý do và xác nhận. Khi hủy, trả chỗ, hủy QR đang chờ và lưu lịch sử. Không hủy lại đơn đã hủy.
- Trước ngày khởi hành, khách gửi yêu cầu hủy nếu đã thu tiền hoặc đơn đã xác nhận, kể cả đơn miễn phí và đơn xác nhận chưa thu tiền. Từ ngày khởi hành, hướng khách liên hệ hỗ trợ.
- Chỉ đơn đã xác nhận mới được yêu cầu đổi chuyến trước ngày khởi hành. Khách chọn lịch khác còn đủ chỗ của cùng tour và xem chênh lệch giá dự kiến trước khi gửi. Với đơn chờ chưa thu tiền, khách có thể hủy rồi đặt lại.
- Nếu giá khác mức khách đã đồng ý, chặn duyệt. Nhân viên từ chối, nêu lý do và đề nghị khách gửi lại theo giá mới. Khi đổi thành công, chuyển chỗ, giữ mã đơn và lịch sử thanh toán. Khách trả phần còn thiếu nếu giá tăng. Nếu số đã thu vượt giá mới, ghi nhận thanh toán thừa và nhân viên xử lý hoàn tiền thủ công.
- Mỗi đơn chỉ có một yêu cầu đang chờ xử lý. Khách theo dõi trạng thái, có thể rút trước khi nhân viên xử lý và gửi yêu cầu mới sau khi yêu cầu trước kết thúc nếu đơn vẫn đủ điều kiện.
- Khi gửi yêu cầu, hủy QR đang chờ. Trong lúc chờ, khách được xem đơn và rút yêu cầu, không được thanh toán thêm, sửa thông tin người đặt hoặc hành khách hay gửi yêu cầu khác. Khi yêu cầu kết thúc, áp dụng lại điều kiện chỉnh sửa của đơn. Sau khi rút hoặc bị từ chối, khách có thể tạo lại QR nếu vẫn đủ điều kiện.
- Yêu cầu hủy chưa xử lý chuyển sang **Hết hạn** khi đến ngày khởi hành. Yêu cầu đổi chuyến chưa xử lý hết hạn khi đến ngày khởi hành sớm hơn giữa chuyến hiện tại và chuyến đề nghị, theo giờ Việt Nam. Khi yêu cầu hết hạn, giữ nguyên đơn và gửi email hướng dẫn liên hệ hỗ trợ. Nhân viên vẫn có thể xử lý trực tiếp trên đơn theo quyền hiện có.
- Dashboard **Đơn đặt tour** hiển thị số yêu cầu đang chờ và bộ lọc đơn có yêu cầu. Trong **Yêu cầu của khách**, nhân viên kiểm tra lại đơn, số chỗ và giá liên quan trước khi chấp nhận. Khi chấp nhận hoặc từ chối, ghi lý do và gửi email kết quả cho khách.
- Khi hủy đơn đã thu tiền, giữ lịch sử thanh toán và hướng dẫn khách liên hệ về hoàn tiền. Nhân viên xử lý hoàn tiền thủ công ngoài hệ thống. Phạm vi này không bao gồm tính phí hủy tự động, tự chuyển tiền hoặc quản lý hoàn tiền riêng.

## Quyết định triển khai

### Quyền và contract liên quan

- Khách phải đăng nhập để tạo đơn. Khi xem, thanh toán hoặc thao tác trên đơn, hệ thống kiểm tra liên kết giữa đơn và tài khoản đang đăng nhập. Trùng email hoặc số điện thoại không cấp quyền truy cập.
- Website gọi BFF qua HTTP. BFF lấy danh tính từ phiên đăng nhập và chuyển ngữ cảnh người dùng đến Booking qua gRPC. Phạm vi khách hàng gồm tạo đơn, danh sách và chi tiết đơn của mình, sửa liên hệ và hành khách, quản lý QR, hủy trực tiếp, gửi và rút yêu cầu. Phản hồi chỉ chứa dữ liệu dành cho khách.
- Nhân viên dùng quyền hiện có để xem đơn (`booking.get_all`), hủy đơn (`booking.cancel`) hoặc đổi chuyến (`booking.change_departure`). BFF kiểm tra quyền theo thao tác.

### Đơn, chỗ và yêu cầu của khách

- Booking quản lý đơn, hành khách và sức chứa. Kiểm tra lại giá, số chỗ và đơn đang giữ khi ghi nhận đặt tour. Hai khách cùng đặt chỗ cuối chỉ một người thành công. Nếu khách gửi lại sau khi mất phản hồi, dùng cơ chế chống trùng của dự án để trả kết quả đã có sau khi kiểm tra quyền.
- Lưu yêu cầu hủy hoặc đổi chuyến gắn với đơn, phân biệt trạng thái yêu cầu với trạng thái đơn. Với đổi chuyến, lưu chuyến đề nghị và giá khách đã đồng ý để đối chiếu lúc duyệt. Khi rút, duyệt, từ chối hoặc hết hạn xảy ra đồng thời, chỉ một kết quả kết thúc yêu cầu được ghi nhận.
- Dashboard đọc số yêu cầu đang chờ, lọc đơn và xử lý yêu cầu qua BFF. Tái sử dụng thao tác đổi chuyến của Booking để giữ chỗ mới và trả chỗ cũ trong cùng giao dịch. Nếu đổi thất bại, giữ nguyên đơn và chỗ cũ.

### Thu tiền và gửi thư

- Payment phân biệt khoản cần thu, yêu cầu thanh toán và giao dịch nhận tiền. Cấp lại QR giữ nguyên khoản cần thu. Đổi từ cọc sang trả đủ đóng khoản cũ và tạo khoản khác. Khi nhận tiền đúng hạn nhưng thông báo đến muộn, chỉ xác nhận một lần nếu khoản còn mở, chưa thu và đơn còn hiệu lực. Nếu khoản đã đóng hoặc đơn đã hủy, chuyển sang đối soát.
- Booking nhận kết quả từ Payment qua Kafka theo cơ chế giao nhận của dự án. Khi nhận lại cùng kết quả hoặc nhận sự kiện hết hạn cũ sau thành công, không cộng tiền, xác nhận chỗ hoặc gửi thư lần nữa. Việc khách mở màn hình thanh toán chỉ đọc trạng thái đã ghi nhận.
- Booking và BFF dùng cùng Redis để phát thông báo cập nhật qua SSE. Kết nối SSE kiểm tra quyền xem đúng đơn và yêu cầu thanh toán, sau đó gửi tín hiệu để trình duyệt đọc lại API trạng thái. Ca kiểm thử tích hợp SSE dùng Redis cùng PostgreSQL và Kafka.
- Dùng Notification để gửi thư giao dịch và nhắc hạn. Trước khi gửi nhắc, kiểm tra lại điều kiện trên đơn hiện tại. Dùng lại khóa chống trùng khi thử gửi lại cùng một thư sau lỗi tạm thời.

## Quyết định kiểm thử

- **Điểm kiểm thử chính là HTTP qua BFF.** Mở rộng cách kiểm thử tạo đơn, đổi chuyến và thanh toán đang có. Dùng Booking và Payment qua gRPC, PostgreSQL, Kafka và đồng hồ có thể điều khiển. Mô phỏng SePay ở biên tích hợp. Gửi yêu cầu với các phiên khách và nhân viên khác nhau, sau đó đọc lại đơn, lịch khởi hành, khoản thu và lịch sử qua giao diện được cấp quyền.
- **Đánh giá kết quả quan sát được.** Kiểm tra dữ liệu khách nhìn thấy, thao tác bị từ chối và trạng thái còn nguyên sau lỗi. Không ràng buộc kiểm thử vào tên hàm nội bộ, thứ tự gọi hàm hay cấu trúc bảng. Thử ngay trước, đúng và sau các mốc giờ Việt Nam.
- **Thử các tình huống đồng thời.** Gửi lại yêu cầu tạo đơn sau mất phản hồi, tranh chỗ cuối, nhận trùng webhook, nhận tiền theo QR cũ sau khi cấp lại và rút yêu cầu cùng lúc nhân viên duyệt. Đọc lại sau khi kết quả bất đồng bộ đã được xử lý.
- **Giao diện và email.** Theo cách kiểm thử hiển thị thao tác thanh toán và cấp lại QR hiện có, kiểm tra các nút, nhãn và giới hạn thao tác của khách và nhân viên. Kiểm tra luồng đăng nhập quay về đặt tour, bố cục trên điện thoại và máy tính ở cả hai ngôn ngữ. Thu thư tại đầu ra thử nghiệm của Notification để kiểm tra người nhận, nội dung, liên kết, thời điểm và số thư, không gửi khách thật.

## Tiêu chí nghiệm thu

### Tạo đơn và giữ chỗ

- [ ] Khách chưa đăng nhập chọn chuyến và số khách rồi đăng nhập thành công vẫn thấy lựa chọn cũ trước khi tạo đơn.
- [ ] Hai tài khoản tranh chỗ cuối chỉ tạo được một đơn giữ chỗ. Gửi lại thao tác thành công sau khi mất phản hồi trả đúng đơn cũ và không trừ thêm chỗ.
- [ ] Không tạo đơn nếu thiếu người lớn, vượt 10 khách hoặc thiếu trường liên hệ bắt buộc. Đủ thông tin liên hệ thì có thể đặt cho 10 người dù chưa nhập danh sách. Sửa liên hệ không đổi hồ sơ hoặc quyền truy cập đơn.
- [ ] Trước khi khách xác nhận bước 2, chưa có đơn hoặc chỗ giữ mới. Khi giá đổi hoặc thiếu chỗ, khách thấy giá mới hoặc số chỗ còn lại và hệ thống chưa tạo đơn. Sau khi tạo, thay đổi giá chuyến không làm đổi giá đơn.
- [ ] Cùng tài khoản và chuyến chỉ có một đơn chờ còn hạn kể cả khi khách gửi đồng thời. Đơn đã xác nhận cho phép đặt thêm sau cảnh báo. Đơn đã hủy không cản đặt mới.
- [ ] Đơn tạo lúc 10:00 trước ngày đi giữ chỗ đến 10:30. Đơn tạo lúc 23:50 đêm trước ngày đi chỉ giữ đến 23:59. Hết hạn chưa trả tiền thì đơn bị hủy và trả chỗ. Trong ngày đi không thể tự đặt online.
- [ ] Đơn miễn phí đủ chỗ được xác nhận ngay và không tạo QR. Đơn có phí hiển thị QR, đếm ngược và tự cập nhật kết quả.

### Thanh toán và đối soát

- [ ] Với đơn 10 triệu đồng, khách chọn trả 10 triệu hoặc cọc 3 triệu. Khi nhận đủ cọc đúng hạn, đơn được xác nhận và khách có thể trả 7 triệu còn lại từ chi tiết đơn.
- [ ] Đơn tạo lúc 10:00 giữ đến 10:30. QR cấp ngay hết hạn lúc 10:15. Mở lại lúc 10:05 vẫn thấy mã cũ. Cấp lại lúc 10:20 chỉ được dùng đến 10:30.
- [ ] Ngân hàng ghi nhận lúc 10:14 theo QR cũ, thông báo đến hai lần lúc 10:21 khi khoản vẫn mở. Khách chỉ được ghi nhận một lần trả tiền, QR thay thế ngừng chờ và chỉ có một thư xác nhận.
- [ ] Khách tải được QR, sao chép thông tin chuyển khoản hoặc kiểm tra thủ công. Khi Booking ghi nhận khoản thu, trang đang mở tự cập nhật qua SSE và khách mở được đơn từ màn hình kết quả. Phiên của khách khác không mở được kết nối SSE của đơn. Sau khi kết nối lại, trang đọc trạng thái mới nhất.
- [ ] Đổi cọc 3 triệu chưa thu sang trả đủ 10 triệu thì đóng khoản 3 triệu và cảnh báo bỏ mã cũ. Với yêu cầu cọc 20% do nhân viên lập, khách thấy đúng số tiền và hạn nhân viên đã chọn.
- [ ] Khách không tự chia nhỏ số dư sau cọc. Nếu còn thiếu tiền khi qua hạn thanh toán, nhân viên nhận cảnh báo và chỗ đã xác nhận vẫn được giữ.
- [ ] Chuyển sai tiền hoặc nội dung không tự xác nhận. Nếu ngân hàng ghi nhận lúc 10:29 nhưng báo lúc 10:32 sau khi đơn bị hủy lúc 10:30, đơn vẫn bị hủy. Giao dịch xác định được đơn liên quan có hướng dẫn xác minh cho khách.
- [ ] Với đơn tạo hộ chưa có yêu cầu thu, khách tự trả được toàn bộ số dư. Đơn đã xác nhận còn nợ sau hạn vẫn thanh toán được và cả khách lẫn nhân viên thấy cảnh báo.
- [ ] Khách chuyển 3 triệu theo mã cọc cũ sau khi đã đổi sang trả đủ 10 triệu. Giao dịch cần đối soát, không tự xác nhận khoản mới hoặc chỗ trên chuyến.

### Tour đã đặt và quyền truy cập

- [ ] Khách thấy đơn tự đặt và đơn nhân viên đã liên kết. Khách không thể xem hay thao tác trực tiếp trên đơn khác dù trùng thông tin liên hệ.
- [ ] Trên điện thoại ở cả hai ngôn ngữ, khách xem được lịch trình, trạng thái, hạn giữ chỗ, lịch sử giao dịch và số tiền còn thiếu.
- [ ] Thẻ đơn hiển thị đúng tab theo trạng thái và ngày đi. Đơn đã xác nhận vẫn giữ trạng thái đó khi chuyến kết thúc. Khách không nhận được dữ liệu nội bộ qua trang chi tiết hoặc API.
- [ ] Trước hạn, khách sao chép thông tin người đặt vào danh sách, thấy tiến độ cập nhật và sửa liên hệ mà không đổi chủ đơn. Không tự đổi số khách từng nhóm. Từ ngày đi, khách chỉ có thể liên hệ hỗ trợ để sửa.
- [ ] Tour một ngày kết thúc trong ngày đi. Thiếu thời lượng không tự chuyển vào tab đã hoàn thành. Thiếu điểm tập trung hiện nội dung chờ thông báo.
- [ ] Trên điện thoại, thanh tổng tiền và nút tiếp tục không che biểu mẫu. Trên máy tính, tóm tắt đơn nằm bên phải. Cả hai hiển thị tiến trình và các trạng thái tải, trống, lỗi, hết chỗ, hết hạn và thành công.

### Hủy đơn và đổi chuyến

- [ ] Đơn miễn phí hoặc đã xác nhận chưa thu tiền phải qua yêu cầu hủy. Hủy trực tiếp đơn chờ chưa thu cần lý do và xác nhận, trả chỗ và vô hiệu hóa QR.
- [ ] Khi có yêu cầu chờ, khách không thể gửi thêm yêu cầu khác. Rút yêu cầu không làm đổi đơn. Nhân viên thấy số lượng và lọc được đơn có yêu cầu.
- [ ] Khách chỉ chọn lịch khác cùng tour còn đủ chỗ và thấy chênh lệch dự kiến. Nếu hết chỗ khi duyệt hoặc nhân viên thiếu quyền, chuyến cũ được giữ nguyên. Khi xử lý xong, khách nhận email kết quả.
- [ ] Khách hủy được đơn chờ thanh toán chưa thu tiền. Gửi yêu cầu hủy đơn đã thu tiền hoặc đổi chuyến không tự hủy đơn, đổi lịch hay hoàn tiền.
- [ ] Đơn chờ thanh toán không thể gửi yêu cầu đổi chuyến. Khi chờ hủy hoặc đổi chuyến, QR cũ bị hủy, khách không thể trả thêm hoặc sửa người đặt và hành khách. Sau khi rút hoặc bị từ chối, khách có thể sửa nếu còn hạn và tạo lại QR nếu còn nợ.
- [ ] Chênh lệch tăng từ 500.000 lên 800.000 đồng thì không thể duyệt. Đổi thành công giữ mã đơn, lịch sử và tính lại số dư theo giá mới.
- [ ] Đổi từ ngày 20/01 sang 15/01 hoặc ngược lại, yêu cầu còn chờ đều hết hạn khi sang ngày 15/01 theo giờ Việt Nam. Yêu cầu hủy hết hạn vào ngày đi của đơn. Trong cả hai trường hợp, khách nhận thư và đơn không đổi.
- [ ] Khi khách rút yêu cầu cùng lúc nhân viên duyệt, hai bên thấy cùng một kết quả. Nếu rút thành công, đơn giữ nguyên. Nếu duyệt thành công, thay đổi chỉ áp dụng một lần.
- [ ] Khi đổi đơn đã trả đủ 10 triệu sang chuyến giá 9 triệu, khách thấy thanh toán thừa 1 triệu và hướng dẫn liên hệ. Đổi sang chuyến giá 11 triệu thì khách có thể trả thêm 1 triệu. Cả hai trường hợp đều giữ lịch sử thu ban đầu.

### Email và nhắc hạn

- [ ] Mỗi thư có liên kết đúng đơn. Duyệt hủy chỉ gửi một thư xác nhận hủy. Duyệt đổi chuyến chỉ gửi một thư có chuyến mới và chênh lệch giá. Chỉ hết hạn hoặc cấp lại QR không phát sinh thư.
- [ ] Chỉ email tài khoản nhận thông báo dù liên hệ trên đơn đã đổi. Hủy do hết hạn chỉ gửi một thư. Mỗi mốc nhắc gửi tối đa một lần và không gửi khi đơn không còn đủ điều kiện.
- [ ] Đơn tạo lúc 23:54 đêm trước ngày đi nhận thư ghi hạn 23:59 và không nhận nhắc bù. Nếu hết hạn giữ chỗ, thư hủy có mã đơn, hướng dẫn hỗ trợ người đã chuyển tiền và không kết luận khách chưa chuyển.
- [ ] Trong lúc chờ hủy hoặc đổi chuyến, đến mốc nhắc vẫn không gửi thư nhắc trả tiền. Khi nhân viên từ chối, khách nhận kết quả và đơn giữ nguyên.

## Ngoài phạm vi

- Đặt không cần đăng nhập, nhận đơn theo thông tin liên hệ trùng khớp, thêm cổng thanh toán hoặc cho khách tự chia nhỏ số dư.
- Khách tự đổi số lượng, đổi sang tour khác, tự điều chỉnh giá hoặc thu thập CCCD và hộ chiếu.
- Tự động tính phí hủy, chuyển tiền hoàn, xây dựng nghiệp vụ hoàn tiền riêng hoặc bổ sung cấu hình điểm tập trung trong quản trị tour.

## Ghi chú

Áp dụng các quy ước về [đơn đặt tour](dashboard-bookings.md), [thu tiền](dashboard-payments.md), [thử lại](../adr/0004-request-retries-and-idempotency.md), [đối soát](../adr/0007-payment-reconciliation.md) và [giao nhận qua Kafka](../adr/0010-nestjs-kafka-transport.md). Việc kiểm tra luồng thanh toán bằng SePay mô phỏng không xác nhận kết nối với tài khoản SePay thực.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi mở trong phạm vi đã thống nhất.
