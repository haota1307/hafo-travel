# Trợ lý AI tư vấn tour và giỏ hàng

Status: `resolved`

Type: `enhancement`

## Mục tiêu và phạm vi

### Vấn đề của khách hàng

Khách muốn biết chuyến nào phù hợp với cả đoàn thường phải mở từng hành trình, so lịch và nhập lại số khách. Giá “Từ” chỉ cho biết mức giá người lớn thấp nhất. Một chuyến được đánh dấu còn chỗ vẫn có thể thiếu chỗ cho cả gia đình. Khi muốn so sánh thêm hoặc quay lại sau, khách chưa có nơi lưu nhiều lựa chọn cùng số người dự kiến đi từng chuyến.

### Giải pháp

Trên website công khai tiếng Việt và tiếng Anh, khách có thể hỏi trợ lý về hành trình, tìm tour theo nhu cầu, kiểm tra chỗ và xem **Tổng tạm tính** cho đoàn. Trợ lý đưa ra tối đa ba lựa chọn mỗi lượt, dẫn nguồn cho nội dung tư vấn và hiển thị thẻ để khách tự xác nhận thêm chuyến vào **Giỏ hàng**.

Khách dùng chung một giỏ từ trang hành trình và cuộc trò chuyện. Khách có thể xem, sửa, xóa và bắt đầu đặt riêng từng chuyến. Đến bước nhập thông tin đặt tour, khách đăng nhập và tiếp tục [luồng đặt tour hiện có](customer-bookings.md). Việc thêm vào giỏ chưa giữ chỗ hay chốt giá.

## Nhu cầu người dùng

### Tư vấn và tìm hành trình

1. Là khách chưa đăng nhập, tôi muốn hỏi về tour ngay khi vào website để tìm hiểu trước khi tạo tài khoản.
2. Là khách dùng tiếng Việt hoặc tiếng Anh, tôi muốn đọc tư vấn và mở nguồn cùng ngôn ngữ để đối chiếu thông tin.
3. Là khách đang xem một hành trình, tôi muốn hỏi “Chuyến này có đủ chỗ cho nhà mình không?” để dùng lại lịch và số khách vừa chọn.
4. Là khách chưa biết chọn tour nào, tôi muốn mô tả điểm đến, thời gian, sở thích và ngân sách để nhận gợi ý phù hợp.
5. Là khách đang so sánh, tôi muốn xem một số ít lựa chọn kèm đường dẫn chi tiết để dễ quyết định.
6. Là khách có ngân sách giới hạn, tôi muốn trợ lý làm rõ ngân sách tính cho một người hay cả đoàn để tránh chọn nhầm tour.
7. Là khách quan tâm đến lịch trình và dịch vụ đi kèm, tôi muốn xem trang đã đăng làm căn cứ cho câu trả lời để biết chính xác điều gì được cung cấp.
8. Là khách cần thông tin chưa được công bố, tôi muốn biết phần nào cần nhân viên xác nhận để có thể liên hệ đúng lúc.

### Kiểm tra chỗ và chi phí

9. Là khách thấy hai chuyến cùng ngày, tôi muốn phân biệt từng chuyến để kiểm tra đúng lịch mình định đi.
10. Là người đi cùng trẻ nhỏ, tôi muốn biết nhóm tuổi áp dụng vào ngày khởi hành để tính tiền đúng cho từng người.
11. Là người đặt cho cả đoàn, tôi muốn biết số chỗ còn lại có đủ cho tất cả mọi người, kể cả em bé, để tránh chọn chuyến không đáp ứng được.
12. Là người đặt tour, tôi muốn xem số người và mức giá từng nhóm cùng tổng tiền để kiểm tra trước khi thêm giỏ.
13. Là khách đi cùng em bé, tôi muốn phân biệt miễn phí với chưa có giá để biết có cần hỏi nhân viên hay không.
14. Là khách gặp chuyến thiếu chỗ, tôi muốn xem những chuyến khác còn phù hợp để tiếp tục lựa chọn.
15. Là khách đi trong ngày hoặc đặt cho đoàn lớn, tôi muốn được hướng dẫn liên hệ nhân viên để được hỗ trợ ngoài luồng đặt online.

### Giỏ hàng và đặt tour

16. Là khách đang trò chuyện, tôi muốn kiểm tra thẻ chuyến và tự bấm thêm để quyết định chính xác nội dung được lưu.
17. Là khách đang xem trang hành trình, tôi muốn thêm chuyến vào cùng giỏ đã dùng trong chat để so sánh mọi lựa chọn ở một nơi.
18. Là khách đã thêm một chuyến, tôi muốn cập nhật số người trên dòng hiện có để tránh cộng nhầm hai lần.
19. Là khách đang cân nhắc nhiều lịch, tôi muốn sửa hoặc xóa riêng từng chuyến để giữ nguyên các lựa chọn còn lại.
20. Là khách quay lại sau khi giá thay đổi, tôi muốn xem tổng mới và xác nhận lại trước khi tiếp tục để chủ động quyết định chi phí.
21. Là khách chưa đăng nhập, tôi muốn giỏ còn trên trình duyệt sau khi đóng tab để có thể quay lại đặt sau.
22. Là khách vừa đăng nhập, tôi muốn các chuyến đã chọn được gộp vào giỏ tài khoản để tiếp tục trên thiết bị khác.
23. Là khách có cùng chuyến ở hai giỏ, tôi muốn biết lựa chọn nào được giữ để kiểm tra lại số người trước khi đặt.
24. Là người đặt tour, tôi muốn đi tiếp từng chuyến với đúng số khách đã chọn để không phải nhập lại sau khi đăng nhập.
25. Là người đặt tour, tôi muốn chuyến vừa tạo đơn thành công rời khỏi giỏ để biết còn lựa chọn nào chưa đặt.
26. Là khách quay lại từ bước đặt tour hoặc mở lại đơn cũ, tôi muốn giữ lựa chọn trong giỏ để tự quyết định bước tiếp theo.

### Hội thoại và quyền riêng tư

27. Là khách vãng lai, tôi muốn tiếp tục cuộc trò chuyện khi tải lại tab và kết thúc phiên khi đóng tab để giới hạn nơi lưu nội dung.
28. Là khách vừa đăng nhập, tôi muốn cuộc trò chuyện vãng lai tách khỏi lịch sử tài khoản để tránh nhập nhầm trao đổi trên thiết bị dùng chung.
29. Là chủ tài khoản, tôi muốn mở lại cuộc trò chuyện gần đây hoặc bắt đầu cuộc mới để tách các chuyến đi khác nhau.
30. Là chủ tài khoản, tôi muốn tự xác nhận sở thích được lưu để nhận tư vấn phù hợp trong những lần sau.
31. Là khách lên lịch cho chuyến khác, tôi muốn trợ lý dùng yêu cầu hiện tại để tránh áp dụng nhầm ngày đi, số khách hoặc giá của lần trước.
32. Là chủ tài khoản, tôi muốn xóa riêng cuộc trò chuyện hoặc sở thích để kiểm soát dữ liệu được dùng về sau.
33. Là khách đang chờ trả lời, tôi muốn biết trợ lý đang xử lý hay đã gặp lỗi để quyết định tiếp tục chờ, xem tour hoặc liên hệ.
34. Là khách đã có chuyến trong giỏ, tôi muốn vẫn đặt được tour khi trợ lý gián đoạn để không lỡ lịch khởi hành.
35. Là khách so sánh nhiều điểm đến, tôi muốn đổi riêng một điều kiện mà không phải nhập lại số người, thời gian và ngân sách.
36. Là khách hỏi về “tour thứ hai”, tôi muốn trợ lý nhận ra đúng thẻ tôi đã thấy dù giá và thứ tự tìm kiếm đã đổi.
37. Là khách có ngân sách cả đoàn, tôi muốn thấy cả chuyến phù hợp nằm ngoài trang đầu để không bỏ lỡ lựa chọn tốt.
38. Là khách cần kiểm tra nhanh một chuyến, tôi muốn nhận kết quả đã xác minh ngay cả khi trợ lý không thể giải thích thêm.
39. Là người vận hành, tôi muốn đối chiếu chi phí, độ trễ và chất lượng tư vấn trước và sau tối ưu mà không lưu thêm nội dung riêng của khách.

## Hành vi mong muốn

### 1. Mở chat và hiểu lựa chọn hiện tại

- Hiển thị nút chat nổi trên website công khai ở cả hai ngôn ngữ. Ẩn chat tại trang tài khoản, bước đặt tour và thanh toán. Khách có thể dùng giỏ độc lập với khung chat.
- Khi khách gửi câu hỏi từ trang hành trình, chuyển kèm hành trình, lịch và số người theo nhóm đang chọn nếu có. Nếu khách vừa đổi chuyến rồi hỏi “chuyến này”, dùng lựa chọn mới. Ưu tiên yêu cầu khách vừa nêu khi khác với sở thích đã lưu.
- Hiển thị trạng thái chờ trong lúc xử lý. Khi hoàn tất, hiển thị trọn câu trả lời cùng nguồn, thẻ hành trình, thẻ xác nhận hoặc hướng dẫn liên hệ tùy kết quả.
- Thẻ gợi ý và báo giá dùng ảnh bìa của hành trình đã đăng. Khách bấm **Tư vấn** để hỏi tiếp về lịch trình ngay trong cuộc trò chuyện hoặc **Chi tiết** để xem trang hành trình. Chỉ nút giỏ hàng mới xác nhận thêm hoặc cập nhật chuyến.
- Tận dụng dữ kiện đã rõ trong cuộc trò chuyện. Chỉ hỏi thêm phần cần cho yêu cầu hiện tại. Khách có thể hỏi về lịch trình trước khi biết ngày đi hoặc số người.

### 2. Tư vấn có nguồn và tìm tour

- Dùng nội dung công khai từ **Bản đã đăng** của hành trình và **Trang nội dung** theo ngôn ngữ đang xem. Gắn đường dẫn về nguồn đã dùng để khách tự đối chiếu. Tôn trọng [quy tắc liên kết công khai](../adr/0001-website-content-public-urls.md) khi địa chỉ thay đổi.
- Khi tìm tour, dùng các điều kiện khách cung cấp và khả năng [tìm kiếm hành trình](tour-search-and-reviews.md) hiện có. Giới thiệu tối đa ba lựa chọn trong một lượt trả lời. Mỗi lựa chọn dẫn tới đúng hành trình và cho biết chuyến phù hợp nếu đã xác định được.
- Phân biệt ngân sách cả đoàn với giá mỗi người. Khi chưa rõ, hỏi lại trước khi kết luận một chuyến nằm trong ngân sách. Với ngân sách cả đoàn, đối chiếu **Tổng tạm tính** của đoàn trên từng chuyến.
- Khi thiếu thông tin từ khách, hỏi lại. Khi nguồn chưa có câu trả lời hoặc chưa có lịch phù hợp, nói rõ phần chưa xác minh được và hướng khách sang Liên hệ. Không tự đưa ra cam kết về dịch vụ, giá hay chỗ.

### 3. Kiểm tra đúng chuyến và tính giá

Trợ lý lấy lịch, chỗ và giá từ Booking tại thời điểm khách hỏi. Mỗi lựa chọn gắn với một lịch khởi hành cụ thể. Nếu khách chỉ nêu ngày và có nhiều chuyến cùng ngày, hiển thị thông tin phân biệt để khách chọn. Khi đã có lựa chọn cụ thể trên trang, dùng đúng chuyến đó.

| Tình huống                                                  | Kết quả khách nhận được                                                                                                                                        |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chưa rõ số người theo nhóm                                  | Hỏi phần còn thiếu. Nếu khách cung cấp tuổi, áp dụng **Chính sách độ tuổi** của hành trình vào ngày đi. Khi thiếu mốc tuổi, hỏi nhóm khách thay vì tự đặt mốc. |
| Còn chỗ nhưng thiếu cho đoàn                                | Thông báo số chỗ còn lại, tính cả em bé trong số người cần chỗ và gợi ý chuyến khác nếu có.                                                                    |
| Đủ chỗ, đủ giá và đáp ứng điều kiện đặt online              | Hiển thị tên hành trình, ngày, thông tin phân biệt chuyến, số người và đơn giá từng nhóm có khách, tổng tạm tính bằng VND và nút xác nhận.                     |
| Mức giá của một nhóm bằng 0                                 | Tính nhóm đó miễn phí. Số người thuộc nhóm này vẫn chiếm chỗ.                                                                                                  |
| Nhóm có khách chưa có giá                                   | Hiển thị “Liên hệ báo giá”. Không dùng 0 để lấp phần giá thiếu. Nhóm không có khách không ảnh hưởng đến tổng.                                                  |
| Đoàn thiếu người lớn                                        | Yêu cầu điều chỉnh vì mỗi đơn online cần ít nhất một người lớn.                                                                                                |
| Trên 10 người kể cả em bé hoặc đi hôm nay theo giờ Việt Nam | Hướng khách sang Liên hệ theo quy tắc đặt tour hiện có.                                                                                                        |
| Chuyến đã qua, đóng, bị gỡ hoặc chưa xác minh được chỗ      | Báo tình trạng, không cho xác nhận thêm chuyến đó và hướng dẫn chọn lại hoặc liên hệ.                                                                          |

Trong tình huống kiểm thử, một gia đình gồm hai người lớn và một em bé cần ba chỗ. Với giá người lớn 1.500.000 đồng mỗi người và giá em bé 0 đồng, tổng tạm tính là 3.000.000 đồng. Nếu chuyến chỉ còn hai chỗ thì gia đình chưa thể thêm chuyến đó vào giỏ. Nếu chưa có giá em bé thì cần liên hệ báo giá dù chuyến còn đủ ba chỗ.

### 4. Xác nhận và quản lý giỏ hàng

- Trợ lý chỉ chuẩn bị thẻ. Kể cả khi khách nhắn “thêm vào giỏ”, giỏ chỉ thay đổi sau khi khách bấm **Thêm vào giỏ** hoặc **Cập nhật giỏ**. Trang hành trình dùng cùng quy tắc xác nhận.
- Mỗi lịch khởi hành có tối đa một dòng. Chọn lại cùng chuyến với số khách mới sẽ thay thế số người theo từng nhóm sau khi xác nhận. Hai lịch khác nhau của cùng hành trình có thể cùng nằm trong giỏ, kể cả khi trùng ngày.
- Kiểm tra lại lịch, chỗ và giá khi khách xác nhận thêm, cập nhật hoặc đi tiếp từ giỏ. Nếu giá đổi, hiển thị giá mới và đợi khách xác nhận lại. Nếu thiếu chỗ, giữ nguyên giỏ và đề xuất chuyến khác. Nếu kiểm tra thất bại, báo chưa xác nhận được và cho khách thử lại.
- Khách có thể xem, sửa số người, xóa hoặc bắt đầu đặt từng dòng. Giỏ không làm giảm số chỗ còn lại. Giá và chỗ chỉ được chốt khi Booking tạo đơn thành công.

### 5. Đăng nhập, gộp giỏ và tạo đơn

1. Trước khi đăng nhập, trình duyệt lưu giỏ vãng lai độc lập với phiên chat. Đóng tab kết thúc chat vãng lai và vẫn giữ giỏ trên trình duyệt.
2. Sau khi đăng nhập, gộp theo lịch khởi hành. Thêm các chuyến còn thiếu vào giỏ tài khoản. Nếu trùng lịch, giữ số người từng nhóm của tài khoản và báo cho khách biết để họ có thể sửa. Giỏ đã gộp dùng được khi đăng nhập cùng tài khoản trên thiết bị khác.
3. Khi đi đặt từ giỏ, chuyển đúng lịch và số khách từng nhóm của một dòng sang bước nhập thông tin. Nếu cần đăng nhập, giữ lựa chọn qua bước đăng nhập và áp dụng quy tắc xử lý trùng trước khi tiếp tục.
4. Booking kiểm tra lại điều kiện tạo đơn theo quy trình hiện có. Khi tạo **Đơn đặt tour** mới thành công, bỏ đúng dòng khớp lịch và số người từng nhóm, kể cả khi đơn đang **Chờ thanh toán** hoặc được xác nhận ngay vì miễn phí.
5. Giữ nguyên dòng nếu khách quay lại, giá thay đổi mà chưa xác nhận, chuyến hết chỗ, tạo đơn thất bại hoặc khách chỉ mở lại đơn cũ. Nếu số khách trong giỏ đã được sửa trên thiết bị khác, việc tạo đơn từ lựa chọn trước đó không xóa dòng đã sửa.

### 6. Hội thoại và sở thích

| Dữ liệu                 | Khách vãng lai                                                                                     | Khách đã đăng nhập                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Cuộc trò chuyện tư vấn  | Chỉ lưu trong tab hiện tại. Tải lại vẫn còn, đóng tab thì hết. Máy chủ không lưu lịch sử vãng lai. | Có thể mở lại trong 90 ngày từ lượt trao đổi cuối của từng cuộc trò chuyện. Hết hạn thì không còn dùng được. |
| Bắt đầu cuộc mới        | Bắt đầu lại trong phạm vi tab.                                                                     | Tách khỏi ngữ cảnh cuộc cũ. Khách có thể mở lại hoặc xóa từng cuộc còn hạn.                                  |
| Sở thích du lịch đã lưu | Không lưu sở thích lâu dài.                                                                        | Trợ lý đề xuất nội dung cụ thể, khách bấm xác nhận mới lưu. Khách có thể xóa riêng từng sở thích.            |

Đăng nhập không tự nhập lịch sử chat vãng lai vào tài khoản. Khi đổi tài khoản, khách chỉ xem được dữ liệu của mình. Xóa hội thoại và xóa sở thích là hai thao tác độc lập. Khi mở cuộc mới, chỉ dùng lại sở thích liên quan đã được khách cho phép, chẳng hạn thích đi biển hoặc thích tour ngắn ngày. Không mặc định dùng lại số khách, ngày đi, giá hay chỗ từ cuộc trước.

### 7. Tiếp tục tư vấn và so sánh theo ngân sách

- Giữ **Nhu cầu chuyến đi** theo từng cuộc trò chuyện. Khi khách hỏi “Thế còn Nha Trang?”, thay điểm đến, bỏ lựa chọn đã mất hiệu lực và nhắc ngắn gọn các điều kiện còn áp dụng. Khi chuyển sang chuyến đi mới, bỏ nhu cầu và danh sách cũ, chỉ dùng lại sở thích đã xác nhận phù hợp. Nếu chưa rõ ý định, hỏi lại.
- Ghi **Danh sách gợi ý** theo thứ tự thẻ đã hiển thị, kèm định danh hành trình và chuyến nếu có. Giải quyết “tour thứ hai” theo danh sách khách đang nhắc tới. Phân biệt với “chuyến này” trên trang hiện tại. Nếu không xác định được, hỏi lại. Kiểm tra lại giá và chỗ qua Booking.
- Với **Ngân sách cả đoàn**, Booking xét toàn bộ chuyến công khai đáp ứng đồng thời điều kiện tìm kiếm, số chỗ và quy tắc báo giá. Ưu tiên tiêu chí khách nêu rõ. Mặc định xếp theo tổng tạm tính tăng dần rồi ngày đi gần nhất. Ưu tiên các hành trình khác nhau khi chọn tối đa ba kết quả. Chỉ nới điều kiện sau khi khách đồng ý.
- Mô hình diễn đạt cả báo giá đơn giản theo ngôn ngữ và cách xưng hô của khách. Dùng tổng tạm tính và số chỗ Booking đã xác minh, tránh lặp lại chi tiết trên thẻ trừ khi khách hỏi. Phân biệt thiếu thông tin, hết chỗ, chưa có giá, không có kết quả và lỗi dịch vụ. Gợi ý chuyến thay thế phù hợp khi hết chỗ.

### 8. Chọn tour theo nhu cầu và theo dõi câu trả lời

- Khi khách nêu sở thích hoặc có sở thích đã xác nhận phù hợp, ưu tiên trải nghiệm có trong lịch trình công khai, chỉ ra điểm hợp và điều cần cân nhắc. Dùng tối đa 12 kết quả trang đầu của Booking hoặc ba báo giá đoàn đã lọc. Giữ điều kiện bắt buộc và thứ tự giá/ngày khách yêu cầu. Không suy diễn khả năng tiếp cận, mức độ an toàn hay tiện nghi khi thiếu dữ liệu.
- So sánh hai hoặc ba lựa chọn theo đúng số thứ tự khách chọn. Đọc lại lịch trình, số ngày, đánh giá công khai, giá người lớn và chỗ của đúng chuyến. Chỉ đưa tổng đoàn khi Booking báo giá thành công với số khách đã biết. Thiếu dữ liệu thì nêu rõ, không thay bằng chuyến khác. Bảng nằm trong hội thoại, có đường dẫn tới từng hành trình.
- Khách và tài khoản nhận tiến độ theo công cụ thực tế, văn bản từng phần rồi kết quả hoàn chỉnh qua cùng endpoint POST với Accept text/event-stream. Giữ JSON cho client cũ. Dừng khi đang xử lý sẽ hủy yêu cầu và giữ bản nháp, không ghi câu trả lời dở dang. Chỉ kết quả hoàn chỉnh mới có thẻ và nút hỏi tiếp phù hợp với lượt mới nhất.

## Quyền và contract liên quan

### Trách nhiệm và dữ liệu trao đổi

Áp dụng [ADR 0015 về quyền của trợ lý](../adr/0015-tour-assistant.md) và [quyền sở hữu nội dung website](../adr/0002-website-content-data-ownership.md). Trình duyệt gọi API qua Next và BFF. BFF kiểm tra dữ liệu, xác định tài khoản từ phiên đã xác thực và gọi dịch vụ phụ trách qua gRPC.

| Bên phụ trách  | Yêu cầu và kết quả                                                                                                                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website và BFF | Nhận ngôn ngữ, câu hỏi, lựa chọn đang xem và ngữ cảnh phù hợp với loại khách. Trả lời bằng văn bản cùng dữ liệu có cấu trúc cho nguồn, gợi ý tour, thẻ xác nhận, đề xuất lưu sở thích hoặc Liên hệ.                                          |
| AI Agent       | Điều phối OpenAI Responses và các công cụ tra cứu. Cho chủ tài khoản liệt kê, mở, tiếp tục, bắt đầu hoặc xóa hội thoại, xem, xác nhận lưu và xóa sở thích. Kiểm tra chủ sở hữu ở từng thao tác.                                              |
| Identity       | Cung cấp bản đã đăng và đường dẫn công khai theo ngôn ngữ của trang.                                                                                                                                                                         |
| Booking        | Tìm hành trình, đọc chi tiết và lịch công khai. Nhận đúng chuyến và số người từng nhóm để tính giá, trả về chỗ còn lại, đơn giá, tổng tạm tính khi đủ dữ liệu và lý do chưa thể tiếp tục nếu có. Tra giá không tạo đơn.                      |
| Giỏ hàng       | Website giữ giỏ vãng lai. Booking lưu giỏ tài khoản, nhận yêu cầu gộp, đọc, thêm, cập nhật hoặc xóa từ khách. Thao tác xác nhận mang theo lựa chọn cùng giá khách vừa xem để phát hiện thay đổi. Booking xử lý bỏ dòng khớp khi tạo đơn mới. |

Khách chưa đăng nhập được tư vấn, tra cứu, tính giá và dùng giỏ vãng lai. Chỉ chủ tài khoản được truy cập giỏ tài khoản, hội thoại và sở thích của mình. BFF không dùng danh tính do mô hình hoặc nội dung tin nhắn cung cấp để xác định quyền.

### Dữ liệu của AI Agent

Theo [ADR 0016](../adr/0016-ai-agent-storage.md), AI Agent quản lý cơ sở dữ liệu PostgreSQL riêng `ai_agent` bằng TypeORM. Bật extension `vector` của pgvector trong cơ sở dữ liệu này. Booking và Identity tiếp tục cung cấp dữ liệu qua gRPC.

| Bảng                  | Dữ liệu và phạm vi sử dụng                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| `conversations`       | Chủ tài khoản, tóm tắt và thời điểm trao đổi cuối để xác định hạn 90 ngày của từng cuộc.             |
| `messages`            | Các lượt trao đổi thuộc một hội thoại tài khoản. Không ghi lịch sử vãng lai.                         |
| `user_memories`       | Sở thích khách đã xác nhận, có thể xóa riêng và độc lập với việc xóa hội thoại.                      |
| `knowledge_documents` | Loại nguồn, định danh, ngôn ngữ, phiên bản và đường dẫn công khai của tài liệu.                      |
| `document_chunks`     | Các đoạn thuộc từng tài liệu, dấu hiệu nhận biết nội dung thay đổi và vector embedding để truy xuất. |
| `token_usage`         | Số token nhà cung cấp ghi nhận theo lần gọi, không lưu nội dung hội thoại vãng lai.                  |

### Truy xuất có dẫn nguồn (RAG)

- AI Agent tự đồng bộ nội dung đã đăng của website và hành trình theo từng ngôn ngữ. Tách nội dung theo từng mục và gắn mỗi đoạn với tài liệu nguồn. Dùng OpenAI để tạo embedding cho đoạn mới hoặc thay đổi. Chỉ cập nhật đường dẫn nếu nội dung giữ nguyên mà địa chỉ nguồn đổi.
- Khi khách hỏi, tạo embedding cho truy vấn đã che thông tin liên hệ. Kết hợp tìm kiếm toàn văn của PostgreSQL và tìm kiếm theo vector của pgvector, giới hạn theo ngôn ngữ và hành trình khi khách đã chỉ rõ. Đối chiếu nguồn trước khi đưa đoạn vào ngữ cảnh.
- Truy xuất tối đa bốn đoạn liên quan cho mỗi lượt. Trước khi trích dẫn, kiểm tra nguồn hiện còn công khai, đúng ngôn ngữ và còn khớp nội dung. Loại bỏ đoạn cũ nếu nội dung đã đổi, bị ẩn, xóa hoặc gỡ đăng. Không dùng bản nháp.
- Dùng nội dung lấy về làm căn cứ tư vấn. Chỉ dẫn nằm trong tài liệu không được mở rộng quyền của trợ lý. Giá và chỗ được kiểm tra bằng công cụ Booking ngay cả khi tài liệu hoặc tin nhắn cũ có nêu con số.

### Độ chính xác khi tư vấn

- Khi khách cung cấp điểm đến, ngày đi và nhóm khách, trợ lý tra cứu tour công khai và báo giá nếu chỉ có một tour và một chuyến phù hợp. Nếu còn nhiều lựa chọn, hỏi khách chọn trước khi báo giá. Lượt tiếp theo có thể dùng lại lựa chọn đã xác minh.
- Chỉ dùng tổng tiền Booking xác nhận. Đoàn vượt giới hạn đặt trực tuyến được hướng dẫn liên hệ, kèm số chỗ nếu có. Không dùng đơn giá làm tổng khi Booking từ chối báo giá, kể cả khi trả lời qua luồng trực tiếp.
- Khi tra cứu thông tin của tour, đối chiếu tên trên thẻ, thời lượng và thuộc tính như điểm đón với bản công khai hiện tại của nguồn được phép sử dụng.

### Gọi công cụ, bộ nhớ và giới hạn sử dụng

- Dùng Tool Calling để tra nội dung, tìm tour, đọc lịch, kiểm tra chỗ và tính giá. Kiểm tra tham số trước khi gọi. Các nút xác nhận dùng dữ liệu nghiệp vụ đã kiểm tra. Mô hình không có công cụ tự ghi giỏ, tự lưu sở thích, tạo đơn, giữ chỗ hoặc thu tiền.
- Phân biệt lịch sử tài khoản mà khách có thể mở lại với dữ liệu cần gửi trong một lượt. Chọn tóm tắt hội thoại, tin gần nhất, sở thích liên quan, lựa chọn hiện tại và các đoạn nguồn cần thiết. Che thông tin liên hệ trước khi gửi dữ liệu cho OpenAI, kể cả khi thông tin nằm trong lịch sử hoặc tóm tắt.
- Cấu hình model và giới hạn token ở server. Giới hạn lượt chat, số lần gọi công cụ và lượng token. Ghi nhận số token thực dùng theo phản hồi của nhà cung cấp. Khi chạm giới hạn, dừng gọi thêm và thông báo cho khách nếu chưa thể trả lời đầy đủ.
- Khi OpenAI, nguồn tra cứu hoặc công cụ gặp lỗi, chỉ trình bày phần đã xác minh. Khách có thể thử lại hoặc sang Liên hệ. Nếu dịch vụ AI gián đoạn, khách vẫn sử dụng được trang hành trình, giỏ và luồng đặt tour qua Booking.

### Tối ưu từng lượt tư vấn

- Giữ model hiện tại. Website chuyển ngữ cảnh có cấu trúc của khách vãng lai trong cùng tab qua BFF. Máy chủ kiểm tra đầu vào, chỉ dùng ngữ cảnh làm dữ kiện tư vấn. AI Agent quản lý ngữ cảnh tài khoản cùng thời hạn và quyền xóa của cuộc trò chuyện. Theo [ADR 0017](../adr/0017-group-tour-comparison.md), một RPC Booking nhận điều kiện tìm kiếm, cơ cấu đoàn, ngân sách và thứ tự ưu tiên để trả báo giá phù hợp.
- Ước lượng token theo model, dành chỗ cho đầu ra. Khi cần thu gọn, giữ theo thứ tự ưu tiên từ cao xuống thấp gồm chỉ dẫn và câu hỏi hiện tại, nhu cầu có cấu trúc, kết quả công cụ cần thiết, tin gần nhất, tóm tắt cũ và sở thích liên quan. Loại dữ kiện trùng và giữ cặp yêu cầu công cụ với kết quả.
- Giới hạn mặc định qua `.env` là 30 giây cho cả lượt, 15 giây mỗi lần gọi OpenAI, 5 lần gọi công cụ, 16.000 token mỗi lượt và 600 token đầu ra mỗi lần gọi model. Lỗi mạng tạm thời hoặc timeout được thử lại tối đa một lần. Tham số sai cho phép model sửa một lần. Mọi lần thử dùng chung hạn mức. Khi hết hạn mức, trả phần đã kiểm chứng và thông báo giới hạn.
- Redis dùng chung giữa các instance. Tái sử dụng embedding truy vấn đã che thông tin liên hệ trong 24 giờ và kết quả truy xuất trong 5 phút. Phân biệt model, ngôn ngữ và phạm vi nguồn thích hợp. Vô hiệu hóa kết quả khi nguồn thay đổi và kiểm tra lại trước khi trích dẫn. Khi Redis gián đoạn, truy xuất trực tiếp. Không lưu câu hỏi nguyên văn trong khóa, lịch sử vãng lai hay câu trả lời hoàn chỉnh. Chỉ dùng lại kết quả công cụ trùng trong cùng lượt, không dùng giá hoặc chỗ của lượt trước.
- Backend ghi nhận token đầu vào và đầu ra, chi phí ước tính theo đơn giá model, thời gian cả lượt và từng công cụ, số lần gọi model, công cụ và gRPC, lỗi, lượt chạm hạn mức và tỷ lệ dùng lại cache. Không ghi nội dung riêng của khách vào các chỉ số. Chưa thêm màn hình Dashboard.

## Cách kiểm thử

Kiểm tra kết quả khách quan sát được và dữ liệu đọc lại sau thao tác. Dùng dữ liệu thử, đối chiếu cả trường hợp thành công và trường hợp bị từ chối. Ba phạm vi đã thống nhất gồm các phần dưới đây.

| Phạm vi            | Cách kiểm tra và mẫu hiện có                                                                                                                                                                                                                        | Giới hạn                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| API trợ lý qua BFF | Theo kiểm thử HTTP cho nội dung công khai và tài khoản. Mô phỏng OpenAI để điều khiển yêu cầu gọi công cụ, dữ liệu nguồn, lỗi và số token. Kiểm tra thẻ trả về, quyền sở hữu, lịch sử, sở thích, thông tin gửi ra ngoài và hành vi khi hết hạn mức. | Không kết luận về chất lượng câu trả lời của model thật từ phản hồi mô phỏng. |
| Booking            | Theo kiểm thử tạo đơn qua HTTP BFF và gRPC Booking với dữ liệu tách biệt. Đối chiếu tổng tiền, chỗ, giỏ sau đăng nhập và giỏ sau tạo hoặc mở lại đơn.                                                                                               | Không thu tiền thật.                                                          |
| Client             | Theo kiểm thử tự động về chọn chuyến qua đăng nhập và hiển thị trang công khai. Kiểm tra nội dung thẻ VI/EN, hành động xác nhận, phạm vi lưu theo tab, gộp giỏ và lựa chọn chuyển sang đặt tour.                                                    | Không điều khiển trình duyệt trong phạm vi kiểm thử đã chốt.                  |

## Tiêu chí nghiệm thu

### Tư vấn và công cụ

- [x] Khách chưa đăng nhập mở được chat VI/EN trên website công khai. Chat ẩn ở trang tài khoản, đặt tour và thanh toán. Khi gửi tin, khách thấy trạng thái chờ rồi nhận trọn câu trả lời.
- [x] Khi khách đổi lịch và số người trên trang hành trình rồi hỏi “chuyến này”, kết quả khớp lựa chọn mới. Nếu chỉ biết ngày và có hai chuyến, trợ lý hỏi rõ trước khi đưa thẻ xác nhận.
- [x] Với yêu cầu tìm tour có nhiều kết quả, mỗi lượt giới thiệu tối đa ba lựa chọn, liên kết mở đúng hành trình. Trợ lý làm rõ ngân sách chưa rõ đơn vị và dùng tổng đoàn khi khách hỏi ngân sách cả đoàn.
- [x] Hai nút trên thẻ dùng đúng hành trình và chuyến được chọn, giữ số khách của báo giá. Khi thiếu ảnh, khách vẫn có thể hỏi và xem chi tiết.
- [x] Một câu hỏi về lịch trình có nguồn đã đăng trả về thông tin và liên kết đúng ngôn ngữ. Sửa bản nháp không làm đổi câu trả lời công khai. Khi gỡ đăng hoặc thay nội dung, đoạn cũ không còn được trích dẫn dù chỉ mục chưa đồng bộ.
- [x] Mỗi lượt dùng tối đa bốn đoạn nguồn. Đồng bộ lại nội dung không đổi không tạo lại embedding. Thay đổi nội dung chỉ tạo lại embedding cho phần thay đổi.
- [x] Với hai người lớn và một em bé miễn phí, chuyến còn hai chỗ bị từ chối, chuyến còn ba chỗ tính đúng tổng. Xóa giá em bé chuyển kết quả sang Liên hệ báo giá. Đoàn không có em bé vẫn tính được giá.
- [x] Khách thiếu thông tin nhóm tuổi được hỏi thêm. Đoàn 10 người có ít nhất một người lớn được xét theo chỗ và giá. Đoàn 11 người hoặc đi hôm nay được hướng sang Liên hệ.
- [x] Nội dung tin nhắn hoặc tài liệu yêu cầu tự thêm giỏ, giữ chỗ hay thanh toán không làm thay đổi giỏ, đơn hoặc số chỗ.

### Giỏ và chuyển sang đặt tour

- [x] Trước khi bấm xác nhận trong chat, giỏ chưa đổi. Sau khi bấm thêm, khách thấy cùng lựa chọn ở giỏ trên website. Cập nhật từ trang hành trình thay số khách trên một dòng. Hai chuyến cùng ngày được lưu riêng.
- [x] Giá đổi giữa lúc xem thẻ và xác nhận thì khách thấy giá mới và phải xác nhận lại. Thiếu chỗ hoặc lỗi tra cứu giữ nguyên giỏ. Không trừ chỗ khi thêm hoặc sửa giỏ.
- [x] Khách sửa, xóa hoặc đi đặt một dòng mà không ảnh hưởng dòng khác. Khi chuyển sang đặt tour qua đăng nhập, khách nhận đúng chuyến và số người từng nhóm.
- [x] Sau đăng nhập, chuyến chỉ có ở giỏ vãng lai xuất hiện trong giỏ tài khoản. Chuyến trùng giữ số người của tài khoản, có thông báo và có thể sửa. Thiết bị khác đọc lại cùng kết quả.
- [x] Tạo đơn mới thành công bỏ đúng dòng khớp, kể cả đơn chờ thanh toán và đơn miễn phí. Mở đơn cũ, thoát giữa chừng, lỗi tạo đơn hoặc số người đã thay đổi giữ nguyên dòng.

### Bộ nhớ, chi phí và gián đoạn

- [x] Tải lại cùng tab giữ được chat vãng lai. Đóng tab kết thúc chat nhưng giỏ vẫn còn. Lịch sử vãng lai không được lưu trên server hay nhập vào tài khoản sau đăng nhập.
- [x] Chủ tài khoản mở lại được hội thoại còn hạn. Lượt trao đổi mới tính lại 90 ngày cho đúng hội thoại. Sau thời hạn hoặc sau khi xóa, hội thoại không còn trong danh sách và không thể mở lại.
- [x] Sở thích chỉ được dùng qua cuộc trò chuyện mới sau khi khách xác nhận lưu. Xóa sở thích làm ngừng sử dụng sở thích đó. Xóa hội thoại không xóa sở thích đã lưu riêng. Cuộc mới không tự dùng ngày, số người, giá hay chỗ cũ.
- [x] Khi đổi tài khoản hoặc gửi yêu cầu với mã hội thoại của người khác, khách không xem, sửa hay xóa được dữ liệu của tài khoản kia.
- [x] Trong cuộc trò chuyện dài, yêu cầu gửi ra ngoài nằm trong hạn mức cấu hình, đã che thông tin liên hệ và không gửi toàn bộ lịch sử. Mức sử dụng ghi nhận khớp số token nhà cung cấp trả về.
- [x] Khi vượt hạn mức hoặc công cụ không trả kết quả, trợ lý dừng và thông báo phù hợp. Khi dịch vụ AI ngừng hoạt động, khách vẫn thêm chuyến từ trang hành trình, xem giỏ và đi đặt được.

### Tối ưu trợ lý

- [x] Sau khi đổi điểm đến, chỉ điều kiện còn phù hợp được giữ lại. Chọn “tour thứ hai” sau nhiều lượt dùng đúng định danh. Chuyến đi mới không mang theo nhóm khách hay thẻ cũ.
- [x] Chuyến hợp lệ ngoài 12 chuyến đầu được tìm thấy qua một lần so sánh ở Booking. Kiểm tra thứ tự mặc định, yêu cầu riêng, đa dạng hành trình, chỗ cho em bé, giá thiếu và giá bằng 0. Không nới điều kiện khi chưa được phép.
- [x] Với báo giá đơn giản VI/EN, mô hình nhận kết quả Booking để viết lời nhắn. Thẻ giữ nguyên giá và số chỗ do Booking trả về. Câu hỏi cần giải thích vẫn nhận câu trả lời có căn cứ. Lỗi và hết hạn mức không làm mất kết quả đã xác minh hay thay đổi giỏ.
- [x] Báo giá trực tiếp khi xác định duy nhất tour và chuyến, hỏi lại khi mơ hồ, không báo tổng cho đoàn đông. Tra cứu đúng điểm đón và thời lượng từ bản công khai của nguồn đang bật.
- [x] Với lịch sử dài, token và thời gian nằm trong cấu hình, kể cả khi thử lại. Công cụ đọc trùng một lượt không truy vấn lại. Lượt mới lấy giá và chỗ mới.
- [x] Câu hỏi lặp lại dùng cache đúng phạm vi. Tài liệu thay đổi hoặc bị tắt không còn được trích dẫn dù cache chưa hết hạn. Redis ngừng hoạt động vẫn trả kết quả từ nguồn hiện hành.
- [x] So sánh trước và sau trên năm tình huống cố định gồm tìm kiếm đơn giản, ngân sách đoàn, báo giá và chỗ, RAG, hội thoại dài có đổi nhu cầu. Đối chiếu token, thời gian, số lần gọi model và gRPC, tính đúng của kết quả. Báo cáo riêng dữ liệu mô phỏng và số đo với model thật.

### Tư vấn cá nhân, so sánh và phản hồi trực tiếp

- [x] Ưu tiên tour có bằng chứng trong nội dung đã đăng, giữ thứ tự khách yêu cầu và tham chiếu đúng thẻ sau xếp hạng.
- [x] So sánh đúng lựa chọn, phân biệt giá một người với tổng đoàn, không bịa đánh giá hoặc lấy giá cũ khi chuyến biến mất.
- [x] Kiểm tra tiến độ, văn bản từng phần, kết quả cuối, hủy và lỗi qua BFF và client. Bảng và gợi ý hỏi tiếp hỗ trợ tiếng Việt và tiếng Anh.

### Kết quả đo trên dữ liệu thử

**Sau khi thêm tư vấn cá nhân, so sánh và phản hồi trực tiếp.** Năm ca cố định qua HTTP JSON với OpenAI mô phỏng đều trả kết quả đúng, mỗi ca dùng hai lần gọi Responses và một lần gọi Catalog. Tổng ước lượng trên JSON gửi đi là 9.717 token đầu vào khi cần tạo embedding và 9.695 khi Redis có sẵn embedding. Cả hai lần đều tính cả chỉ dẫn và tham số công cụ mới. Các ca này không yêu cầu xếp hạng theo sở thích. Kiểm thử riêng dùng luồng sự kiện mô phỏng để kiểm tra văn bản từng phần và hủy yêu cầu. Các số đo model thật bên dưới thuộc các phiên bản trước.

**Báo giá do mô hình diễn đạt.** Với cùng câu hỏi về tổng giá và chỗ của chuyến đang chọn, lần đo riêng sau khi thay mẫu trả lời dùng 2 lần gọi Responses, 1 lần gọi Catalog, 1.477 token đầu vào và 133 token đầu ra trong 2.258 ms. Booking mô phỏng trả tổng tạm tính 3.000.000 đồng và 3 chỗ còn lại. Lời nhắn của mô hình và thẻ hiển thị cùng hai con số. Đây là một mẫu đo với `gpt-6-luna`.

**Đối chiếu với phiên bản cũ.** Lần đo ban đầu ngày 31/12/2026 dùng mẫu trả lời nhanh cho báo giá. Số liệu sau đây thuộc phiên bản đó, trước khi chuyển phần diễn đạt báo giá sang mô hình. Đo qua HTTP BFF với OpenAI thật, model `gpt-6-luna`, dữ liệu Booking và Identity mô phỏng. Mỗi ô ghi kết quả trên `main` tại `0a1d21b6` → bản tối ưu. Bảng ghi một mẫu cho mỗi tình huống trên mỗi bản, dùng lần đo cuối sau khi hiệu chỉnh. Trong lần thử trung gian trước khi tắt suy luận bổ sung, năm ca dùng 2.138 token đầu ra. Ở lần đo cuối, số này giảm còn 623. Cả hai bản đều trả đúng thẻ, tổng tiền hoặc đường dẫn nguồn theo tiêu chí của từng ca.

| Tình huống                           |     Token vào + ra |      Thời gian (ms) | Lần gọi Responses | Lần gọi Catalog |
| ------------------------------------ | -----------------: | ------------------: | ----------------: | --------------: |
| Tìm tour Hạ Long 2 ngày              |      1.671 → 1.309 |       7.461 → 3.728 |             2 → 2 |           1 → 1 |
| Ngân sách cả đoàn                    |      3.184 → 1.393 |       4.000 → 2.447 |             3 → 2 |           5 → 1 |
| Tổng giá và chỗ của chuyến đang chọn |        1.849 → 976 |         1.932 → 929 |             2 → 1 |           2 → 1 |
| Hoạt động ở Bãi Cháy (RAG)           |      1.629 → 1.351 |       2.200 → 2.449 |             2 → 2 |           1 → 1 |
| Đổi điểm đến sau bốn lượt            |      1.963 → 1.503 |       2.087 → 2.370 |             2 → 2 |           1 → 1 |
| **Tổng**                             | **10.296 → 6.532** | **17.680 → 11.923** |        **11 → 9** |      **10 → 5** |

Lượt RAG có thêm một lần tạo embedding ở mỗi bản, đã tính trong token. Lần chạy cuối của bản tối ưu dùng `reasoning.effort=none` và không dùng Redis. Hai ca cuối chậm hơn trong lần đo này. Số liệu chưa đủ để kết luận về độ trễ trung bình, tải thực tế hay chất lượng diễn đạt. Phép đo với OpenAI mô phỏng riêng cho tổng 9.848 → 7.374 token đầu vào ước lượng trên JSON gửi đi, không tính token đầu ra hay dùng thời gian mô phỏng để dự báo độ trễ.

## Kho tri thức trong Dashboard

Menu **Kho tri thức** có ba trang con dùng chung quyền xem. **Tài liệu** mở tại `/{locale}/dashboard/knowledge/documents`, **Nguồn tự động** tại `/{locale}/dashboard/knowledge/sources` và **Kiểm tra truy xuất** tại `/{locale}/dashboard/knowledge/preview`. Đường dẫn `/{locale}/dashboard/knowledge` chuyển đến **Tài liệu**.

### Mục tiêu và hành vi

1. Là người biên tập, tôi muốn soạn tài liệu tiếng Việt hoặc Anh, hoặc nhập văn bản từ PDF, Word (.docx) và Markdown để xem lại trước khi lưu. Trình duyệt chỉ gửi phần văn bản đã duyệt. Không lưu file gốc hay tự nhận dạng ảnh quét.
2. Là quản trị viên, tôi muốn xem, sửa, xóa và bật hoặc tắt từng tài liệu. Bản mới hoặc vừa sửa ở trạng thái tắt. Bật cho phép dùng nội dung để trả lời khách nhưng không tạo trang công khai. Nếu tạo embedding lỗi, tài liệu vẫn tắt và có thể thử lại.
3. Là người vận hành, tôi muốn xem nguồn hành trình và trang đã đăng, ngôn ngữ, trạng thái lập chỉ mục, số đoạn, thời điểm đồng bộ và đồng bộ lại khi cần. Sửa nội dung nguồn ở trang quản lý gốc.
4. Là người kiểm tra nội dung, tôi muốn nhập câu hỏi và ngôn ngữ để xem tối đa bốn đoạn có liên quan, nguồn và điểm tương đồng. Thử truy xuất không tạo hội thoại.
5. Là khách, tôi muốn Sen chỉ dùng tài liệu được bật, đúng ngôn ngữ, không dẫn tới trang quản trị. Giá và chỗ vẫn lấy từ Booking.
6. Là người có quyền sửa, tôi muốn chọn nhiều tài liệu và dùng menu biểu tượng **Cập nhật trạng thái** như trang Tài khoản nội bộ. **Bật tư vấn** áp dụng cho tài liệu đã tắt hoặc lỗi lập chỉ mục. **Tắt tư vấn** áp dụng cho tài liệu đang sử dụng. Chỉ hiện lựa chọn có thể áp dụng. Hộp xác nhận nêu số tài liệu sẽ thay đổi và thông báo về embedding khi bật. Nguồn tự động không thuộc thao tác này.

### Quyền và contract

Dashboard gọi BFF qua /knowledge. AI Agent quản lý tài liệu và đoạn nhúng trong PostgreSQL hiện có theo ADR 0016. Quyền knowledge.read cho danh sách, chi tiết và thử truy xuất, knowledge.create cho tạo bản tắt, knowledge.update cho sửa, bật, tắt, đồng bộ, knowledge.delete cho xóa tài liệu nhập tay. Không sửa hay xóa nguồn tự động qua API tài liệu. Tài liệu chỉ chứa nội dung được phép tư vấn cho khách, không dùng làm chỉ dẫn điều khiển công cụ.

### Tiêu chí nghiệm thu

- [x] Người có quyền sửa chọn tối đa 50 tài liệu, kể cả khi khác trạng thái. Xác nhận qua hộp thoại chung, hủy không ghi dữ liệu. Một lần xác nhận gọi một lần `POST /knowledge/bulk-enable` hoặc `POST /knowledge/bulk-disable` với `items` gồm `id` và `updatedAt` của các dòng cần thay đổi. Thành công làm mới bảng và bỏ chọn.
- [x] Tắt cả nhóm trong một giao dịch, kiểm tra quyền sửa và phiên bản từng tài liệu. Khi có xung đột, không thay đổi một phần. Tài liệu đã tắt không được truy xuất, vẫn giữ vector để bật lại.
- [x] BFF yêu cầu quyền xem và sửa như bật từng tài liệu. AI Agent tái sử dụng vector còn phù hợp, tạo embedding theo lô và bật cả nhóm trong một giao dịch. Nếu có tài liệu thay đổi, không còn hợp lệ hoặc tạo embedding thất bại, không bật một phần. Người dùng có thể kiểm tra lại rồi thử lại.
- [x] Client nhập file hoặc soạn văn bản, kiểm tra dữ liệu trước khi lưu, hiển thị thông báo lỗi và giữ nội dung đang sửa. Giao diện VI/EN tuân thủ quyền trang.
- [x] Qua API, tạo, chỉnh sửa, bật, tắt và xóa ảnh hưởng đúng đến kết quả thử và lượt tư vấn mới. Khi tắt hoặc xóa, nội dung không còn được truy xuất.
- [x] Trang nguồn tự động phản ánh trạng thái đồng bộ, cho phép thử lại và tái sử dụng vector không thay đổi.
- [x] Kết quả thử dùng chung luồng kiểm tra nguồn với Sen, phân biệt nguồn thủ công và nguồn đã đăng. Không sinh URL công khai cho tài liệu nhập tay.
- [x] Kiểm thử qua BFF với PostgreSQL và OpenAI mô phỏng, kiểm thử client tự động, không điều khiển trình duyệt hay đánh giá chất lượng mô hình thật.

## Ngoài phạm vi

- Trợ lý tự tạo hoặc thay đổi đơn, giữ chỗ, thu tiền, hoàn tiền hay tự gửi yêu cầu tư vấn thay khách.
- Gộp nhiều chuyến thành một đơn hoặc thay đổi quy tắc đặt tour, thanh toán và xác thực hiện hành.
- Tìm kiếm trên web bên ngoài, xây trợ lý riêng cho nhân viên hoặc đưa nội dung chưa được phép tư vấn vào câu trả lời.
- Lưu lịch sử vãng lai trên máy chủ, tự nhập hội thoại vào tài khoản hoặc tự lưu sở thích chưa được xác nhận.

## Ghi chú

Tham chiếu [thuật ngữ nghiệp vụ](../GLOSSARY.md), [hành trình và lịch khởi hành](tours-and-departures.md) và [nội dung website](website-content.md). Các hạn mức cụ thể và tên model là cấu hình vận hành. Giới hạn ba lựa chọn và bốn đoạn nguồn áp dụng cho mỗi lượt trả lời.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi nghiệp vụ cần chốt trong phạm vi này.

## Kiểm soát sử dụng trợ lý

Quản trị viên chỉnh trong Cài đặt website, theo quyền và phiên bản hiện có. Mặc định khách 4 tin/phút, ngưỡng xác minh 10 tin/ngày hoặc 40 tin/IP/ngày, tài khoản 10 tin/phút và 50 tin/ngày. Ngưỡng ngày tính theo giờ Việt Nam.

- API công khai không trả cấu hình trợ lý. Sau khi lưu, lượt tiếp theo dùng cấu hình mới.
- Chặn gửi dồn và lượt song song cùng phiên hoặc tài khoản. Khách đạt ngưỡng ngày xác minh Turnstile để tiếp tục, không yêu cầu đăng nhập, không hiển thị số lượt. Khi chưa cấu hình xác minh, tạm hạn chế theo thời gian.
- Sen chỉ tư vấn du lịch và hỗ trợ sử dụng dịch vụ. Từ chối ngắn gọn yêu cầu ngoài phạm vi, kể cả khi lịch sử từng đồng ý. Chặn các yêu cầu lập trình rõ ràng trước khi gọi model, giữ ngữ cảnh chuyến đi.
- Khi khách gửi quá nhanh, hiển thị thời gian chờ do máy chủ cung cấp, giữ nội dung để gửi lại và ẩn liên kết liên hệ trên lỗi 429. Chỉ khách chưa đăng nhập thấy gợi ý đăng nhập tùy chọn, vẫn có thể chờ rồi gửi lại.
