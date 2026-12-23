# Ghi nhận hoàn tiền thủ công trên đơn đặt tour

Status: resolved

## Mục tiêu và phạm vi

### Vấn đề

Khi khách hủy đơn đã đóng cọc hoặc đổi sang chuyến rẻ hơn, nhân viên có thể đã trả tiền cho khách nhưng trên đơn vẫn chỉ thấy tiền đã thu. Ví dụ, khách trả 10 triệu đồng, đổi sang chuyến giá 8 triệu đồng rồi nhận lại 2 triệu đồng. Đơn vẫn báo thừa 2 triệu đồng, nhân viên khác có thể hoàn lần nữa và báo cáo không phản ánh khoản đã chi. Hủy phiếu thu sẽ làm sai lịch sử nhận tiền.

### Giải pháp

Nhân viên lập **Phiếu hoàn tiền** theo đơn sau khi thực trả cho khách bằng tiền mặt hoặc chuyển khoản. Mỗi lần hoàn có thể kèm chứng từ riêng tư. Nhân viên và khách xem được số tiền đã hoàn theo quyền của mình. Quản lý đối chiếu khoản tiền ra theo ngày thực trả, kể cả khi khoản thu và khoản hoàn thuộc hai kỳ khác nhau.

## Câu chuyện người dùng

### Ghi nhận và hạn mức

1. Là nhân viên đặt tour, tôi muốn lập phiếu ngay trong chi tiết đơn để tránh chọn nhầm khách.
2. Là nhân viên tài chính, tôi muốn chọn đơn từ trang Phiếu hoàn tiền để nhập các khoản đã chi trong ngày.
3. Là nhân viên tài chính, tôi muốn biết số tiền còn giữ của đơn đã hủy để xác định mức tối đa có thể trả lại.
4. Là nhân viên đặt tour, tôi muốn chỉ hoàn phần thừa trên đơn còn hiệu lực để giữ đủ tiền cho chuyến đi.
5. Là nhân viên tài chính, tôi muốn hoàn nhiều lần trên cùng đơn để ghi nhận đúng từng lần trả tiền.
6. Là nhân viên tài chính, tôi muốn lập một phiếu cho khoản hoàn liên quan đến nhiều lần thu để khớp với chứng từ thực trả.
7. Là nhân viên tại quầy, tôi muốn chọn tiền mặt hoặc chuyển khoản độc lập với hình thức thu để ghi đúng cách khách nhận lại tiền.
8. Là nhân viên lập phiếu, tôi muốn thấy mã phiếu, mã đơn và người ghi nhận để dễ tra cứu khi bàn giao ca.
9. Là nhân viên lập phiếu, tôi muốn chọn lý do có sẵn hoặc giải thích lý do khác để người đối chiếu hiểu vì sao hoàn tiền.
10. Là nhân viên tài chính, tôi muốn ghi số tiền giữ lại theo thỏa thuận vào ghi chú để giải thích khoản chênh lệch khi hủy tour.
11. Là nhân viên lập phiếu, tôi muốn nhập ngày giờ thực trả khác thời điểm lập phiếu để ghi nhận đúng kỳ khi nhập muộn.
12. Là nhân viên tài chính, tôi muốn được báo khi ngày hoàn nằm trong tương lai hoặc khi đó chưa thu đủ tiền để kiểm tra lại chứng từ.
13. Là nhân viên lập phiếu, tôi muốn thấy hạn mức mới khi đồng nghiệp vừa ghi nhận một khoản hoàn để tránh nhập vượt số còn lại.
14. Là nhân viên lập phiếu, tôi muốn gửi lại sau khi mất kết nối để nhận kết quả mà không tạo thêm khoản hoàn.
15. Là nhân viên đối soát, tôi muốn phát hiện mã giao dịch ngân hàng đã dùng trên cùng đơn để tránh ghi hai phiếu cho một lần chuyển tiền.

### Chứng từ và sửa sai

16. Là nhân viên lập phiếu, tôi muốn đính kèm nhiều ảnh hoặc tệp PDF để lưu đủ chứng từ cho một lần hoàn.
17. Là nhân viên tại quầy, tôi muốn lập phiếu trước và bổ sung chứng từ sau để ghi nhận tiền đã trả ngay khi chưa có bản chụp.
18. Là nhân viên tải tệp, tôi muốn biết tệp nào lỗi và có thể thử lại hoặc bỏ tệp đó để tiếp tục mà không phải nhập lại biểu mẫu.
19. Là nhân viên đối soát, tôi muốn xem trước, tải chứng từ và biết ai đã tải lên lúc nào để kiểm tra nguồn chứng từ.
20. Là người quản lý, tôi muốn giữ chứng từ của phiếu đã hủy để có thể kiểm tra lại sai sót.
21. Là nhân viên được quyền hủy, tôi muốn hủy phiếu hoàn ghi sai kèm lý do rồi lập phiếu đúng để điều chỉnh số liệu mà vẫn giữ lịch sử.
22. Là nhân viên thu tiền, tôi muốn được cảnh báo và chặn hủy phiếu thu nếu tổng thu sẽ thấp hơn tổng đã hoàn để tránh tạo số dư âm trên đơn.
23. Là người kiểm tra nội bộ, tôi muốn tra các lần lập, bổ sung chứng từ và hủy phiếu trong Nhật ký hệ thống để xác định người thực hiện mà không làm lộ tệp.

### Theo dõi đơn và tra cứu phiếu

24. Là nhân viên đặt tour, tôi muốn thấy riêng giá trị đơn, đã thu, đã hoàn, còn giữ và còn phải thu để giải thích số tiền cho khách.
25. Là nhân viên đặt tour, tôi muốn thấy số có thể hoàn thêm để phân biệt hạn mức với khoản đã thỏa thuận trả khách.
26. Là nhân viên đặt tour, tôi muốn đơn còn hiệu lực hết cảnh báo thanh toán thừa sau khi trả đủ phần chênh lệch để tránh xử lý lại.
27. Là nhân viên đặt tour, tôi muốn đơn đã hủy luôn có số còn phải thu bằng 0 để tránh yêu cầu khách đóng tiếp tiền tour.
28. Là nhân viên đặt tour, tôi muốn xem riêng trạng thái thanh toán và trạng thái hoàn tiền để biết khách đã đóng bao nhiêu và đã nhận lại bao nhiêu.
29. Là nhân viên điều hành, tôi muốn lọc đơn theo trạng thái hoàn tiền và xem nhãn ngay trong cột Thanh toán để rà soát nhanh danh sách.
30. Là nhân viên đối soát, tôi muốn mở lịch sử hoàn tiền trên đơn để kiểm tra từng phiếu và lý do hủy.
31. Là nhân viên tài chính, tôi muốn xem các phiếu của nhiều đơn trong cùng danh sách phân trang để đối chiếu sổ chi.
32. Là nhân viên hỗ trợ, tôi muốn tìm phiếu theo thông tin người đặt, mã đơn, mã phiếu hoặc mã giao dịch để tra cứu cả khi khách thiếu mã phiếu.
33. Là nhân viên tài chính, tôi muốn lọc theo ngày thực trả, hình thức, lý do, trạng thái phiếu và người ghi nhận để khoanh vùng khoản cần kiểm tra.
34. Là nhân viên tài chính, tôi muốn chọn cột và xuất CSV các dòng đã chọn qua nhiều trang để đối chiếu đúng dữ liệu cần dùng.
35. Là quản trị viên, tôi muốn cấp riêng quyền xem, lập và hủy phiếu để phân công theo trách nhiệm của từng nhân viên.
36. Là nhân viên thu tiền, tôi muốn xem công nợ chính xác dù không được mở chứng từ hoàn tiền để thu đúng số còn thiếu.
37. Là nhân viên phụ trách chứng từ, tôi muốn chỉ người có quyền mới mở được tệp kể cả khi biết đường dẫn để bảo vệ thông tin của khách.

### Khách hàng và báo cáo

38. Là chủ tài khoản đặt tour, tôi muốn xem tổng đã thu, đã hoàn và từng lần hoàn còn hiệu lực trên đơn của mình để đối chiếu với tiền thực nhận.
39. Là chủ tài khoản đặt tour, tôi muốn nhận email sau mỗi lần hoàn kèm liên kết tới đơn để kiểm tra số tiền và hình thức nhận.
40. Là khách đã nhận thông báo sai, tôi muốn nhận thư đính chính khi phiếu bị hủy để biết thông tin nào còn đúng.
41. Là khách đặt tour, tôi muốn bỏ qua thông báo của phiếu đã bị hủy trước khi gửi để tránh nhận hai thư trái ngược nhau.
42. Là nhân viên lập phiếu, tôi muốn phiếu vẫn có hiệu lực khi dịch vụ email tạm lỗi để không phải ghi nhận lại tiền đã trả.
43. Là quản lý, tôi muốn thấy tổng thu, tổng hoàn và thực thu theo ngày tiền vào và tiền ra để đọc đúng cả những kỳ có thực thu âm.
44. Là quản lý, tôi muốn thẻ chỉ số, biểu đồ, so sánh kỳ và Top 5 hành trình cùng tính tiền hoàn để các báo cáo khớp nhau.
45. Là nhân viên tài chính, tôi muốn phiếu nhập muộn hoặc hủy do ghi sai cập nhật kỳ thực trả để đối chiếu được với sổ quỹ kỳ đó.

## Hành vi mong muốn

### Phạm vi và hạn mức

- Sau khi trả tiền thành công, nhân viên ghi nhận khoản hoàn trên đơn. Hình thức hoàn là tiền mặt hoặc chuyển khoản ngân hàng, có thể khác hình thức thu. Nhân viên không cần phân bổ tiền hoàn cho từng giao dịch nhận tiền.
- Đơn đã hủy cho phép hoàn tối đa số tiền còn giữ. Nhân viên có thể hoàn ít hơn hạn mức theo thỏa thuận với khách.
- Đơn còn hiệu lực chỉ cho phép hoàn phần tiền còn giữ vượt giá trị hiện tại của đơn.
- Một đơn có thể hoàn nhiều lần. Mỗi lần ghi nhận thành công được lưu vào lịch sử và làm giảm hạn mức tương ứng. Từ chối khoản hoàn vượt hạn mức hoặc khi đơn không còn tiền được phép hoàn.
- Hủy đơn không tự tạo khoản hoàn. Hủy phiếu thu tiền mặt ghi sai vẫn là thao tác riêng theo [quy tắc thu tiền mặt](dashboard-payments.md#thu-tiền-mặt-và-sửa-sai).

### Phiếu hoàn tiền

- Mỗi lần hoàn tạo một phiếu có mã tự sinh, gắn với đơn đang thao tác. Hệ thống ghi người lập phiếu và thời điểm ghi nhận.
- Bắt buộc nhập số tiền hoàn lớn hơn 0, hình thức hoàn, thời điểm thực trả và lý do. Thời điểm thực trả mặc định là hiện tại, có thể khác thời điểm ghi nhận.
- Chọn một trong các lý do **Hủy đơn đặt tour**, **Đổi chuyến**, **Điều chỉnh giá trị đơn**, **Khách thanh toán thừa** hoặc **Khác**. Chọn sẵn lý do khi xác định được từ trạng thái đơn. Chọn **Khác** phải nhập nội dung.
- Nhân viên có thể nhập mã giao dịch ngân hàng, ghi chú và tải tệp chứng từ lên phiếu. Có thể lập phiếu khi chưa có chứng từ đính kèm.

### Thời điểm hoàn và chống ghi nhận trùng

- Cho phép nhập thời điểm thực trả trong quá khứ theo giờ Việt Nam. Từ chối thời điểm trong tương lai hoặc khi tổng thu hợp lệ tính đến thời điểm thực trả không đủ cho các khoản hoàn tính đến lúc đó.
- Khi xác nhận, kiểm tra lại hạn mức hiện tại của đơn. Nếu hai nhân viên cùng ghi nhận và phiếu đầu tiên khiến hạn mức không còn đủ cho phiếu thứ hai, từ chối phiếu thứ hai và thông báo hạn mức mới.
- Bấm xác nhận nhiều lần hoặc gửi lại cùng thao tác sau khi mất kết nối chỉ tạo một phiếu theo [quy ước chống trùng](../adr/0004-request-retries-and-idempotency.md). Hai lần hoàn riêng biệt có thể cùng số tiền.
- Nếu nhân viên nhập mã giao dịch ngân hàng, từ chối mã đã có trên một phiếu hoàn còn hiệu lực của cùng đơn.

### Chứng từ hoàn tiền

- Mỗi phiếu có tối đa 5 tệp JPG, PNG, WebP hoặc PDF, mỗi tệp tối đa 10 MB. Giới hạn áp dụng cho tổng số tệp lúc lập phiếu và những lần bổ sung sau đó.
- Cho phép bổ sung chứng từ khi phiếu còn hiệu lực. Lưu người tải lên và thời điểm tải của từng tệp. Bổ sung chứng từ không thay đổi thông tin tài chính của phiếu.
- Chứng từ được lưu riêng tư. Kiểm tra quyền khi xem trước và tải xuống. Người có quyền Xem và Tạo phiếu có thể xóa chứng từ khỏi phiếu còn hiệu lực sau khi xác nhận tên tệp. Tệp đã xóa không còn truy cập được từ phiếu, không gắn lại bằng mã cũ và không tính vào giới hạn 5 tệp. Xóa chứng từ không thay đổi số tiền hoặc trạng thái phiếu. Phiếu đã hủy giữ nguyên chứng từ để đối chiếu và không nhận thêm tệp.
- Nếu tải tệp thất bại, giữ dữ liệu biểu mẫu và chỉ rõ tệp lỗi. Nhân viên có thể thử lại hoặc chủ động loại tệp lỗi để tiếp tục, sau đó bổ sung chứng từ. Không tự bỏ qua tệp lỗi.

### Công nợ và trạng thái hoàn tiền

- Giữ riêng tổng tiền đã thu hợp lệ và tổng tiền đã hoàn trên các phiếu còn hiệu lực. **Còn giữ** bằng **Đã thu** trừ **Đã hoàn**.
- Với đơn còn hiệu lực, so sánh số tiền còn giữ với giá trị hiện tại của đơn để tính trạng thái thanh toán, phần còn phải thu và phần thanh toán thừa.
- Với đơn đã hủy, trạng thái thanh toán phản ánh tổng thu hợp lệ trước khi trừ tiền hoàn. Số còn phải thu luôn bằng 0, kể cả khi khách chỉ đóng cọc.
- Trạng thái hoàn tiền độc lập với trạng thái đơn và trạng thái thanh toán. **Chưa hoàn tiền** khi chưa có khoản hoàn còn hiệu lực. **Đã hoàn một phần** khi tổng tiền hoàn lớn hơn 0 và nhỏ hơn tổng thu hợp lệ. **Đã hoàn toàn bộ** khi đã trả lại toàn bộ số tiền đã thu và số tiền đó lớn hơn 0.
- Khi giữ lại một phần tiền theo thỏa thuận hủy tour, nhân viên ghi thỏa thuận vào ghi chú. Không quản lý phí hủy riêng. Hiển thị hạn mức dưới nhãn **Có thể hoàn thêm** để phân biệt với nghĩa vụ phải trả khách.

### Sửa sai

- Không sửa hoặc xóa phiếu đã lập. Người có quyền hủy phiếu hoàn tiền phải nhập lý do. Giữ phiếu gốc trong lịch sử cùng người hủy, thời điểm và lý do hủy. Cho phép lập phiếu mới để ghi nhận đúng.
- Hủy phiếu hoàn tiền loại khoản ghi sai khỏi tổng đã hoàn, tính lại công nợ, trạng thái hoàn tiền, hạn mức và thống kê. Thao tác này không thu hồi tiền từ khách.
- Chặn hủy phiếu thu tiền mặt nếu sau khi hủy, tổng thu hợp lệ sẽ thấp hơn tổng tiền đã hoàn còn hiệu lực. Giải thích cho nhân viên biết vì sao không thể hủy và giữ nguyên các phiếu.

### Dashboard

- Trong phần **Thanh toán** của chi tiết đơn, hiển thị giá trị đơn, **Đã thu**, **Đã hoàn**, **Còn giữ**, **Còn phải thu** và **Có thể hoàn thêm**. Hiển thị **Ghi nhận hoàn tiền** khi đủ điều kiện. Cho phép xem lịch sử hoàn tiền, mở chi tiết và hủy phiếu theo quyền.
- Trên danh sách **Đơn đặt tour**, bổ sung bộ lọc trạng thái hoàn tiền. Khi có khoản hoàn còn hiệu lực, hiển thị nhãn **Đã hoàn một phần** hoặc **Đã hoàn toàn bộ** ngay dưới trạng thái thanh toán trong cùng cột.
- Thêm trang **Phiếu hoàn tiền** vào nhóm **Thanh toán**, bên cạnh **Yêu cầu thanh toán** và **Giao dịch nhận tiền**. Dùng chung cách trình bày với [hai trang thanh toán hiện có](dashboard-payments.md). Mỗi dòng là một phiếu. Hỗ trợ tìm kiếm, lọc, phân trang, xem chi tiết, ghi nhận hoàn tiền, hủy phiếu và xuất CSV.
- Menu từng phiếu có Chi tiết, Bổ sung chứng từ và Hủy phiếu hoàn tiền theo quyền và trạng thái. Chi tiết hiển thị bảng chứng từ với ảnh thu nhỏ hoặc biểu tượng tệp, tên tệp, người tải, thời điểm và menu từng tệp để xem trước, tải xuống hoặc xóa. Bấm tên tệp hoặc ảnh để xem trước.

### Danh sách phiếu hoàn tiền

- Hiện mặc định mã phiếu hoàn, mã đơn, người đặt tour, tên tour, số tiền hoàn, hình thức, lý do, trạng thái phiếu, thời điểm hoàn và người ghi nhận. Cho phép bật thêm cột mã giao dịch ngân hàng và thời điểm ghi nhận.
- Tìm theo mã phiếu, mã đơn, tên hoặc số điện thoại người đặt và mã giao dịch ngân hàng. Lọc theo khoảng ngày thực trả, hình thức, lý do, trạng thái phiếu và người ghi nhận.
- Có menu sắp xếp tăng hoặc giảm ở tiêu đề mã phiếu, mã đơn, số tiền, hình thức, lý do, trạng thái, thời điểm thực trả, người ghi nhận, mã giao dịch ngân hàng và thời điểm ghi nhận. Mặc định ưu tiên thời điểm thực trả gần nhất. Đổi thứ tự sẽ sắp xếp toàn bộ kết quả đã lọc trước khi phân trang, quay về trang đầu và giữ các phiếu đã chọn.
- Trạng thái từng phiếu gồm **Còn hiệu lực** và **Đã hủy**. Chỉ hủy từng phiếu, không hỗ trợ hủy hàng loạt.
- Dùng cột chọn dòng và thanh thao tác hàng loạt như Giao dịch nhận tiền. Xuất CSV theo các cột đang hiển thị và các dòng được chọn qua nhiều trang.

### Khách hàng và email

- Trong chi tiết đơn của tài khoản liên kết, khách xem được tổng đã thu, tổng đã hoàn, trạng thái hoàn tiền và từng lần hoàn còn hiệu lực gồm mã phiếu, số tiền, thời điểm thực trả và hình thức hoàn.
- Không trả về cho khách chứng từ, ghi chú nội bộ, người thao tác, hạn mức có thể hoàn thêm hoặc phiếu đã hủy.
- Mỗi lần ghi nhận hoàn tiền thành công, gửi một email đến địa chỉ của tài khoản liên kết với đơn theo [quy ước thông báo đơn đặt tour](customer-bookings.md). Thư gồm mã đơn, tên tour, số tiền vừa hoàn, hình thức, thời điểm thực trả, tổng tiền đã hoàn và liên kết tới chi tiết đơn.
- Đơn chưa liên kết tài khoản khách hàng không gửi email. Nếu hủy phiếu trước khi gửi thông báo, bỏ qua cả thư thông báo và thư đính chính. Nếu đã gửi thông báo thành công, gửi một email đính chính khi hủy phiếu.
- Lỗi gửi thư không làm mất phiếu đã ghi nhận. Thử lại theo cơ chế gửi email đơn đặt tour hiện có và tránh gửi trùng.

### Nhật ký hệ thống

Ghi nhật ký khi lập phiếu, hủy phiếu, bổ sung và xóa chứng từ theo [ADR 0008](../adr/0008-system-audit-logs.md). Mỗi mục gồm người thao tác, thời gian, mã phiếu, mã đơn, số tiền và nội dung thay đổi. Không lưu nội dung tệp hay đường dẫn truy cập chứng từ vào nhật ký.

### Thực thu trên Tổng quan

- Hiển thị riêng tổng tiền đã thu, tổng tiền đã hoàn và thực thu. Thực thu bằng tổng thu hợp lệ trong kỳ trừ tổng tiền hoàn còn hiệu lực trong kỳ, có thể âm.
- Tính khoản hoàn theo thời điểm thực trả theo giờ Việt Nam. Ghi nhận muộn hoặc hủy phiếu ghi sai cập nhật kỳ thực trả. Khoản thu gốc vẫn thuộc kỳ thực nhận theo [ADR 0011](../adr/0011-payment-reporting-period.md).
- Áp dụng cùng cách tính cho các thẻ, biểu đồ, so sánh kỳ trước và Top 5 hành trình theo thực thu trên [Tổng quan](dashboard-overview.md).

## Quyết định triển khai

### Quyền và contract liên quan

Thêm dòng **Phiếu hoàn tiền** trong nhóm **Thanh toán**. Không tự động cấp quyền hoàn tiền cho nhân viên có quyền thu tiền.

| Quyền | Phạm vi                                                      |
| ----- | ------------------------------------------------------------ |
| Xem   | Xem danh sách, chi tiết, xem trước và tải chứng từ, xuất CSV |
| Tạo   | Ghi nhận hoàn tiền, đính kèm, bổ sung và xóa chứng từ        |
| Sửa   | Hủy phiếu hoàn tiền                                          |
| Xóa   | Không hỗ trợ                                                 |

Áp dụng quyền theo từng điểm truy cập trên cả giao diện và API.

- Xem số liệu tổng hợp trên đơn cần **Xem đơn đặt tour** và **Xem yêu cầu thanh toán**. Xem lịch sử phiếu và chứng từ tại đây cần thêm **Xem phiếu hoàn tiền**.
- Từ chi tiết đơn hoặc trang phiếu, chọn đơn để ghi nhận hoàn tiền cần **Tạo phiếu hoàn tiền**, **Xem đơn đặt tour** và **Xem yêu cầu thanh toán**.
- Trang danh sách độc lập yêu cầu **Xem phiếu hoàn tiền**. Hủy từng phiếu cần **Sửa phiếu hoàn tiền**.

### Đơn đặt tour và thanh toán

- Dashboard gọi BFF để tìm đơn, đọc hạn mức, lập phiếu, tìm và lọc danh sách, xem chi tiết, bổ sung chứng từ và hủy phiếu. Dùng cùng quy tắc ghi nhận từ trang phiếu và từ chi tiết đơn. Khi từ chối vì hạn mức thay đổi, trả lại hạn mức hiện tại để nhân viên điều chỉnh.
- Booking cung cấp trạng thái và giá trị hiện tại của đơn. Payment quản lý khoản thu hợp lệ, phiếu hoàn theo đơn và hiệu lực của từng phiếu. Mở rộng nghiệp vụ Refund hiện có, giữ riêng giao dịch nhận tiền và yêu cầu thanh toán theo ADR 0007. Yêu cầu đang chờ, chuyển khoản chưa ghép và phiếu thu đã hủy không làm tăng hạn mức.
- Kiểm tra quyền, dữ liệu đơn, hạn mức và mã giao dịch tại thời điểm ghi. Bảo đảm các thao tác lập phiếu, hủy phiếu thu và hủy phiếu hoàn đồng thời không làm tổng hoàn vượt tổng thu hợp lệ. Dùng lại khóa của cùng thao tác khi thử lại theo ADR 0004.
- Bổ sung tổng đã hoàn, số còn giữ, hạn mức và trạng thái hoàn tiền vào dữ liệu đơn theo quyền. Dùng số còn giữ để tính khoản cần thu tiếp theo trên đơn còn hiệu lực, kể cả sau lần đổi giá tiếp theo. Ghi nhận hoặc hủy phiếu hoàn giữ nguyên trạng thái đơn, chỗ đã xác nhận và lịch sử thu.
- Truyền kết quả lập và hủy phiếu cho Booking theo quy ước Kafka của ADR 0010. Khi nhận lại kết quả hoặc nhận sai thứ tự, không tính hai lần, không làm phiếu đã hủy có hiệu lực trở lại và không gửi trùng email. Tổng quan dùng ngày thực trả và hiệu lực của phiếu, độc lập với thời điểm nhận sự kiện.

### Chứng từ, thông báo và nhật ký

- Mở rộng Media để hỗ trợ chứng từ riêng tư gồm ảnh và PDF. Kiểm tra loại, dung lượng, số lượng và quyền gắn tệp vào đúng phiếu. Chỉ cho truy cập sau khi kiểm tra quyền xem chứng từ. Không dùng đường dẫn ảnh công khai cho chứng từ.
- BFF kiểm tra tài khoản sở hữu đơn khi khách yêu cầu chi tiết. Chỉ trả các trường dành cho khách đã nêu ở phần **Khách hàng và email**. Tách dữ liệu trả về cho khách khỏi dữ liệu phiếu nội bộ.
- Dùng cơ chế gửi thư nền của Booking và Notification. Phân biệt thông báo hoàn tiền với thư đính chính của cùng phiếu. Kiểm tra tình trạng phiếu và kết quả thông báo trước khi gửi. Khi thử lại, nhận diện cùng một thư theo phiếu và loại thông báo.
- Chuyển người thực hiện từ phiên nhân viên đến dịch vụ ghi nhận thay đổi. Lưu sự kiện nhật ký cùng thay đổi nghiệp vụ và chuyển tới Audit theo ADR 0008. Giữ một mục cho mỗi thao tác thành công kể cả khi sự kiện được gửi lại.

## Quyết định kiểm thử

Kiểm tra những gì nhân viên, khách hàng và bên gọi API có thể quan sát. Sau mỗi thao tác, đọc lại phiếu, đơn, công nợ, lịch sử và báo cáo liên quan. Với thao tác bị từ chối, xác minh dữ liệu và thông báo không thay đổi. Tránh phụ thuộc vào cấu trúc bảng, tên lớp hoặc thứ tự gọi hàm.

### Kiểm thử chính qua HTTP của BFF

Dùng lại môi trường kiểm thử tích hợp Đơn đặt tour và Thanh toán với các phiên nhân viên, khách hàng, Booking và Payment qua gRPC, PostgreSQL, Kafka và đồng hồ điều khiển được. Tạo khoản thu qua luồng tiền mặt và chuyển khoản SePay giả lập đang có. Dùng dữ liệu thử cho chứng từ và email, không chuyển tiền hoặc gửi thư tới khách thật.

- **Tiền và công nợ.** Dùng các luồng thu cọc, thanh toán bổ sung, đổi chuyến, hủy đơn và hủy phiếu thu. Đọc lại ở cả phía nhân viên và khách sau khi hoàn một phần, hoàn toàn bộ, bổ sung chứng từ và hủy phiếu. Đối chiếu trạng thái đơn, chỗ, số đã thu, đã hoàn, còn giữ, còn phải thu và hạn mức.
- **Ghi đồng thời và thử lại.** Mở rộng các ca hai nhân viên cùng thu, mất phản hồi và phát lại sự kiện thanh toán. Kiểm tra hai lần hoàn hợp lệ cùng số tiền, mã giao dịch trùng, hai phiếu cùng dùng hạn mức cuối và hủy phiếu thu đồng thời với lập phiếu hoàn.
- **Quyền và chứng từ.** Gọi trực tiếp API với từng quyền bị thiếu và với tài khoản khách khác. Kiểm tra cả đường tải tệp, tệp sai định dạng, quá giới hạn và bổ sung sau khi hủy. Mô phỏng lỗi nhà cung cấp lưu trữ ở bước tải hoặc xác nhận tệp.
- **Email và nhật ký.** Dùng lại cách thu thư thử của luồng thanh toán và cách tra lịch sử qua Audit. Quan sát người nhận, nội dung, liên kết, số lần gửi, trường hợp hủy trước và sau khi gửi, lỗi tạm thời và nội dung nhật ký. Chờ xử lý nền trong thời hạn kiểm thử rồi đọc lại kết quả.
- **Thực thu.** Kế thừa kiểm thử ghép giao dịch muộn và hủy phiếu thu ở hai phía nửa đêm cuối tháng theo giờ Việt Nam. Đặt lần thu, lần hoàn và lần ghi nhận ở ba kỳ riêng biệt. Đối chiếu số liệu trước và sau khi hủy phiếu với kết quả tính trước, gồm kỳ âm và thứ hạng hành trình.

### Kiểm tra có chọn lọc trên trình duyệt

- **Nhân viên.** Từ đơn đã hủy, lập phiếu có ảnh và PDF, thử lại khi tải tệp lỗi, xem trước, tải xuống, bổ sung chứng từ rồi hủy phiếu. Kiểm tra lại lịch sử, nhãn trên đơn, hạn mức và số liệu Tổng quan. Thử luồng ngược từ trang phiếu với đơn thanh toán thừa.
- **Danh sách và CSV.** Dùng lại dữ liệu nhiều trang của kiểm thử xuất giao dịch nhận tiền. Tìm, lọc, bật tắt cột, chọn dòng qua nhiều trang rồi mở tệp CSV tải về để đối chiếu tiêu đề và từng dòng.
- **Khách hàng.** Mở đơn từ liên kết trong thư thử. Đối chiếu từng lần hoàn trên giao diện với số tiền đã nhận, kiểm tra lại sau khi hủy phiếu và xác minh không truy cập được chứng từ nội bộ.

## Tiêu chí nghiệm thu

### Ghi nhận và kiểm soát hạn mức

- [x] Đơn còn hiệu lực đã thu 10 triệu đồng, sau đổi chuyến còn giá 8 triệu đồng. Cho phép hoàn 2 triệu đồng, từ chối hoàn vượt 2 triệu đồng.
- [x] Đơn chưa thu tiền hoặc đơn còn hiệu lực đã thu đủ hay thiếu đều không cho ghi nhận hoàn tiền.
- [x] Đơn đã hủy đã thu 10 triệu đồng. Sau hai lần hoàn 3 triệu và 5 triệu đồng, hạn mức còn 2 triệu đồng. Sau khi hoàn nốt 2 triệu đồng, không thể hoàn thêm.
- [x] Đơn đã hủy đã thu 3 triệu đồng tiền mặt và 7 triệu đồng chuyển khoản. Nhân viên có thể ghi nhận một lần hoàn 5 triệu đồng bằng tiền mặt mà không cần chọn giao dịch thu gốc.
- [x] Khách đã chuyển khoản và được trả lại tiền mặt. Nhân viên ghi nhận đúng hình thức hoàn, xem được khoản hoàn trong lịch sử đơn và vẫn xem được giao dịch chuyển khoản ban đầu.
- [x] Phiếu có mã riêng, đúng đơn, người lập và hai mốc thời gian thực trả và ghi nhận. Thiếu trường bắt buộc hoặc chọn **Khác** mà chưa nhập nội dung thì không lập được phiếu.
- [x] Đơn thu 2 triệu đồng ngày 10 và thêm 3 triệu đồng ngày 12, sau đó bị hủy. Ngày 14, nhân viên nhập khoản hoàn 4 triệu đồng. Hệ thống từ chối nếu ngày thực trả là ngày 11 hoặc ngày 15 và chấp nhận ngày 13.
- [x] Hai nhân viên cùng xác nhận hoàn 4 triệu đồng mỗi người khi hạn mức là 5 triệu đồng. Chỉ một phiếu được lập. Người còn lại thấy hạn mức mới là 1 triệu đồng.
- [x] Bấm xác nhận hai lần hoặc gửi lại cùng thao tác sau khi mất phản hồi chỉ có một phiếu, một lần trừ hạn mức và một thông báo cho tài khoản liên kết.
- [x] Khi hạn mức vẫn đủ, không thể lập phiếu mới trùng mã giao dịch ngân hàng với phiếu còn hiệu lực trên cùng đơn. Sau khi hủy phiếu sai, có thể dùng lại mã đó cho phiếu thay thế.

### Công nợ và sửa sai

- [x] Đơn còn hiệu lực giá 8 triệu đồng đã thu 10 triệu đồng và hoàn 2 triệu đồng. Đơn hiển thị đã thu 10 triệu, đã hoàn 2 triệu, còn giữ 8 triệu và còn phải thu 0 đồng. Hai trạng thái là **Đã thanh toán** và **Đã hoàn một phần**.
- [x] Đơn đã hủy đã thu 10 triệu đồng và hoàn 8 triệu đồng. Phiếu ghi chú giữ lại 2 triệu đồng theo thỏa thuận. Đơn hiển thị **Đã hoàn một phần**, có thể hoàn thêm 2 triệu đồng và còn phải thu 0 đồng. Hoàn nốt 2 triệu đồng thì chuyển sang **Đã hoàn toàn bộ**, còn phải thu vẫn là 0 đồng.
- [x] Người thiếu quyền hủy hoặc chưa nhập lý do không thể hủy phiếu hoàn tiền. Hủy hợp lệ phiếu duy nhất đưa trạng thái về **Chưa hoàn tiền**, khôi phục hạn mức, cập nhật công nợ và thống kê, giữ lịch sử hủy và cho phép lập lại phiếu.
- [x] Đơn chỉ có một phiếu thu tiền mặt 10 triệu đồng và đã hoàn 8 triệu đồng. Hủy phiếu thu bị từ chối kèm lý do, số đã thu và đã hoàn không đổi.

### Chứng từ và quyền truy cập

- [x] Có thể lập phiếu có hoặc không có tệp chứng từ. Khi đính kèm thành công, chứng từ được gắn đúng phiếu.
- [x] Tải một tệp thất bại giữ nguyên biểu mẫu, nêu rõ tệp lỗi và chờ nhân viên thử lại hoặc loại tệp đó. Sau khi xác nhận bỏ tệp lỗi, nhân viên lập được phiếu và có thể bổ sung tệp sau.
- [x] Phiếu có 4 tệp được bổ sung tệp thứ 5 hợp lệ. Từ chối tệp thứ 6, tệp quá 10 MB hoặc sai định dạng. Người có quyền xem được chứng từ, người tải và thời điểm tải, kể cả sau khi hủy phiếu. Người thiếu quyền không thể truy cập trực tiếp tệp.
- [x] Người chỉ có quyền thu tiền không tự có quyền lập hay hủy phiếu hoàn. Người chỉ có quyền Xem phiếu được xem chứng từ và xuất CSV nhưng không thể lập, bổ sung tệp hoặc hủy phiếu.
- [x] Nhân viên có quyền Xem đơn và Xem yêu cầu thanh toán nhưng thiếu quyền Xem phiếu hoàn vẫn xem được tổng đã hoàn và công nợ trên đơn, không xem được lịch sử phiếu và chứng từ.
- [x] Thiếu quyền Tạo phiếu hoàn, Xem đơn hoặc Xem yêu cầu thanh toán đều không thể ghi nhận hoàn tiền từ cả hai màn hình hoặc qua API.

### Dashboard và nhật ký

- [x] Phiếu lập từ chi tiết đơn xuất hiện trên trang **Phiếu hoàn tiền** và ngược lại. Nhân viên tìm, lọc, chuyển trang, mở chi tiết, xuất CSV và hủy phiếu theo quyền.
- [x] Tìm bằng mã giao dịch ngân hàng khi cột này đang ẩn vẫn thấy phiếu. Lọc theo ngày thực trả và trạng thái phiếu trả đúng kết quả. Chọn dòng ở hai trang và xuất CSV chỉ xuất những dòng đã chọn với các cột đang hiện. Không có thao tác hủy hàng loạt.
- [x] Đơn đã thu đủ rồi hủy và hoàn toàn bộ vẫn hiển thị **Đã thanh toán**, bên dưới là **Đã hoàn toàn bộ**. Lọc theo trạng thái hoàn tiền trả về đúng đơn. Đơn chưa có khoản hoàn còn hiệu lực không hiện thêm nhãn.
- [x] Lập phiếu, bổ sung chứng từ và hủy phiếu tạo ba mục nhật ký tương ứng. Có thể đối chiếu mã đơn, mã phiếu, người thao tác, thời gian, số tiền và thay đổi mà không thấy nội dung hay đường dẫn tệp.

### Khách hàng, email và thống kê

- [x] Khách chỉ xem được thông tin hoàn tiền được phép trên đơn thuộc tài khoản của mình. Phiếu đã hủy và dữ liệu nội bộ không xuất hiện trong phản hồi cho khách.
- [x] Tài khoản liên kết nhận một email cho mỗi lần hoàn, dù địa chỉ liên hệ trên đơn khác email tài khoản. Hủy phiếu đã thông báo gửi một thư đính chính.
- [x] Hủy phiếu khi thư còn chờ gửi thì khách không nhận cả hai thư. Đơn không liên kết tài khoản không gửi thư tới email liên hệ. Khi gặp lỗi gửi thư tạm thời, phiếu vẫn có hiệu lực và lần thử lại thành công không gửi trùng.
- [x] Thu 10 triệu đồng tháng 11, hoàn 8 triệu đồng tháng 12 và lập phiếu tháng 1. Nếu không có giao dịch khác, thực thu tháng 11 là 10 triệu đồng, tháng 12 là âm 8 triệu đồng và tháng 1 là 0 đồng. Hủy phiếu hoàn ghi sai đưa thực thu tháng 12 về 0 đồng. Thẻ, biểu đồ, so sánh kỳ và Top 5 dùng cùng kết quả.
- [x] Xóa một chứng từ sau khi xác nhận cập nhật bảng trong chi tiết phiếu và lịch sử đơn, chặn truy cập tệp cũ và ghi một mục nhật ký. Từ chối xóa khi thiếu quyền hoặc phiếu đã hủy.

## Ngoài phạm vi

- Tự chuyển tiền cho khách, gọi ngân hàng hoặc cổng thanh toán để hoàn tiền.
- Lập đề nghị, phê duyệt hoàn tiền, tự tính hoặc quản lý phí hủy riêng.
- Phân bổ phiếu hoàn cho từng giao dịch thu gốc, sửa hoặc xóa phiếu đã lập, hủy phiếu hàng loạt và xóa chứng từ đã lưu.

## Ghi chú

**Trạng thái phiếu hoàn tiền** cho biết một phiếu còn hiệu lực hay đã hủy. **Trạng thái hoàn tiền** so sánh tổng đã hoàn với tổng đã thu của cả đơn. Đơn đã trả lại hết phần thừa vẫn có thể đồng thời hiển thị **Đã thanh toán**, **Đã hoàn một phần** và **Có thể hoàn thêm** bằng 0.

Đối chiếu [thuật ngữ thanh toán](../GLOSSARY.md#thanh-toán), [tách giao dịch khỏi yêu cầu thanh toán](../adr/0007-payment-reconciliation.md) và [quy ước giao nhận sự kiện](../adr/0010-nestjs-kafka-transport.md). Quy tắc hiển thị tiền hoàn và tính thực thu ở đây thay thế việc tạm ẩn tiền hoàn trong phạm vi thu tiền trước đó.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi nghiệp vụ mở sau bốn vòng trao đổi.
