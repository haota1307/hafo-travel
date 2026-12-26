# Quản lý thanh toán trên dashboard

Status: resolved

## Mục tiêu và phạm vi

### Vấn đề

Nhân viên đã có thể lập đơn đặt tour tại quầy nhưng trang Thanh toán đang hiển thị giao dịch mẫu và lấy giá trị đơn làm số tiền giao dịch. Với đơn 10 triệu đồng đã nhận cọc 3 triệu, nhân viên cần biết khách còn nợ 7 triệu, chỗ đã được xác nhận chưa và lần chuyển nào đã dùng để xác nhận cọc. Nếu ngân hàng gửi thông báo muộn hoặc khách chuyển hai lần, nhân viên còn cần tra từng khoản tiền vào để xử lý.

### Giải pháp

Nhân viên có thể yêu cầu khách thanh toán cho đơn đặt tour đã tạo trên dashboard, theo dõi từng khoản tiền nhận được và đối soát chuyển khoản trước khi mở đặt tour trực tuyến. Nhóm Thanh toán có hai trang riêng là **Yêu cầu thanh toán** (`/dashboard/payments`) và **Giao dịch nhận tiền** (`/dashboard/transactions`). Hai trang có quyền Xem độc lập. Phạm vi lần này gồm chuyển khoản qua SePay và thu tiền mặt. Hoàn tiền, thẻ ngân hàng và ví điện tử để sau.

Trang Đơn đặt tour thể hiện công nợ và tự xác nhận chỗ khi thu đủ cọc hoặc đủ tiền. Trang Tổng quan dùng số liệu thu tiền thật. Người quản lý có thể phân quyền từng thao tác nhạy cảm và tra cứu thay đổi trong Nhật ký hệ thống.

### Câu chuyện người dùng

1. Là nhân viên bán tour, tôi muốn xem yêu cầu thanh toán ngay khi mở trang để biết khoản nào còn chờ khách trả.
2. Là nhân viên bán tour, tôi muốn tạo yêu cầu từ danh sách thanh toán hoặc từ đơn đặt tour để thu đúng đơn mà không nhập lại thông tin.
3. Là nhân viên bán tour, tôi muốn xem các lần yêu cầu và các lần thực nhận riêng để giải thích được vì sao một mã QR có nhiều giao dịch.
4. Là nhân viên tư vấn, tôi muốn tìm theo mã thanh toán, mã đơn, tên, điện thoại hoặc email để tra cứu ngay khi khách gọi.
5. Là nhân viên bán tour, tôi muốn lọc yêu cầu theo loại, phương thức, trạng thái, ngày tạo và hạn thanh toán để tìm các khoản sắp đến hạn.
6. Là nhân viên đối soát, tôi muốn lọc theo ngày giao dịch, phương thức và trạng thái đối soát để kiểm tra từng nhóm khoản thu.
7. Là nhân viên đối soát, tôi muốn tìm theo mã giao dịch, tham chiếu ngân hàng hoặc nội dung chuyển khoản để tìm cả tiền về thiếu mã.
8. Là nhân viên đối soát, tôi muốn thấy số giao dịch cần đối soát ở đầu trang Giao dịch nhận tiền để biết còn bao nhiêu việc cần xử lý.
9. Là nhân viên tài chính, tôi muốn sắp xếp theo số tiền hoặc thời gian trên toàn bộ kết quả lọc để tìm đúng khoản lớn nhất hoặc cũ nhất dù có nhiều trang.
10. Là nhân viên tài chính, tôi muốn chọn các cột cần xem và xuất CSV các dòng đã chọn qua nhiều trang để đối chiếu với sổ thu.
11. Là nhân viên bán tour, tôi muốn xem chi tiết và lịch sử trong bảng trượt bên phải để kiểm tra đơn mà vẫn giữ danh sách đang xem.
12. Là nhân viên sử dụng dashboard bằng tiếng Anh, tôi muốn đọc được các nhãn, thông báo và thao tác theo ngôn ngữ đã chọn để xử lý đúng giao dịch.
13. Là nhân viên bán tour, tôi muốn xem tổng giá trị đơn, tiền đã thu, tiền đang chờ và phần còn phải thu để biết có thể yêu cầu khách trả thêm bao nhiêu.
14. Là nhân viên bán tour, tôi muốn điều chỉnh mức cọc mặc định 30% theo tỷ lệ hoặc số tiền để áp dụng đúng thỏa thuận với khách.
15. Là nhân viên bán tour, tôi muốn thu toàn bộ ngay từ đầu hoặc thu bổ sung nhiều đợt sau cọc để phù hợp với lịch trả tiền của khách.
16. Là nhân viên bán tour, tôi muốn biết số tiền đang chờ thu khi đồng nghiệp cũng thao tác trên đơn để tránh yêu cầu khách trả vượt giá trị đơn.
17. Là nhân viên bán tour, tôi muốn thu phần còn thiếu của đơn đã xác nhận trong hoặc sau ngày khởi hành để theo dõi công nợ đến khi khách trả đủ.
18. Là nhân viên điều hành, tôi muốn đơn miễn phí đủ chỗ được xác nhận ngay để tránh phải tạo giao dịch 0 đồng.
19. Là nhân viên bán tour, tôi muốn xem và tải QR hoặc sao chép thông tin chuyển khoản để gửi khách qua kênh liên hệ đang dùng.
20. Là nhân viên bán tour, tôi muốn chọn thời hạn QR trong thời gian giữ chỗ để khách biết chính xác hạn thanh toán.
21. Là nhân viên bán tour, tôi muốn thấy đồng hồ đếm ngược và thông báo khi tiền về để xác nhận với khách ngay khi đang chờ.
22. Là nhân viên bán tour, tôi muốn cấp lại QR hết hạn cho cùng khoản để khách tiếp tục thanh toán mà không tăng số tiền phải thu.
23. Là nhân viên điều hành, tôi muốn phân biệt hạn QR và hạn giữ chỗ để không nhả chỗ chỉ vì QR hết hạn.
24. Là nhân viên bán tour, tôi muốn hủy một yêu cầu đang chờ khi khách đổi ý để ngừng sử dụng mã cũ.
25. Là nhân viên điều hành, tôi muốn xác nhận hủy nhiều yêu cầu kèm lý do và xem số thành công, thất bại để biết yêu cầu nào đã đổi trạng thái.
26. Là nhân viên thu tiền, tôi muốn ghi nhận tiền mặt trong một lần xác nhận để lập phiếu tại quầy mà không phải tạo QR.
27. Là nhân viên thu tiền, tôi muốn ghi đúng giờ nhận, số tiền và ghi chú trên phiếu để đối chiếu cuối ca.
28. Là nhân viên thu tiền, tôi muốn đóng QR của cùng khoản khi khách chuyển sang trả tiền mặt để tránh thu hai lần.
29. Là quản lý được phân quyền, tôi muốn hủy phiếu thu sai kèm lý do và giữ phiếu gốc để truy được người sửa và thời điểm sửa.
30. Là nhân viên thu tiền, tôi muốn thấy công nợ sau khi hủy phiếu và lập lại phiếu đúng để sửa sai mà không làm mất chỗ của khách.
31. Là nhân viên đặt tour, tôi muốn lọc đơn theo trạng thái thanh toán để phân biệt đơn đã xác nhận còn nợ với đơn đã thu đủ.
32. Là nhân viên điều hành, tôi muốn đơn còn hạn tự xác nhận khi thu đủ cọc hoặc đủ tiền để khách không mất chỗ đã thanh toán.
33. Là nhân viên điều hành, tôi muốn tiếp tục xác nhận thủ công khi cần để giữ chỗ mà không làm tăng số tiền đã thu.
34. Là nhân viên điều hành, tôi muốn biết QR nào còn hiệu lực sau khi gia hạn hoặc đổi chuyến để gửi khách mã phù hợp với hạn giữ chỗ mới.
35. Là nhân viên đặt tour, tôi muốn tính lại công nợ và ngừng các yêu cầu vượt mức sau khi đổi giá để tránh thu thừa.
36. Là nhân viên đặt tour, tôi muốn biết số tiền đã thu trước khi hủy đơn để chủ động xử lý với khách và ngừng các QR đang chờ.
37. Là nhân viên đối soát, tôi muốn xem từng khoản chuyển thiếu, thừa, trùng hoặc muộn và lý do cần kiểm tra để giải thích chênh lệch với khách.
38. Là nhân viên đối soát, tôi muốn tìm yêu cầu phù hợp và ghép một giao dịch đủ điều kiện kèm lý do để ghi nhận tiền khách chuyển sai nội dung.
39. Là nhân viên đối soát, tôi muốn đánh dấu khoản đã xử lý bên ngoài kèm lý do để kết thúc kiểm tra mà không tăng số đã thu.
40. Là nhân viên đối soát, tôi muốn tiền chuyển đúng hạn theo QR hết hạn vẫn được ghi nhận khi khoản còn mở để khách không phải trả lại vì ngân hàng báo chậm.
41. Là nhân viên đối soát, tôi muốn thấy cảnh báo khi tiền về cho khoản đã đóng hoặc đơn đã hủy để xử lý riêng mà không tự khôi phục chỗ.
42. Là nhân viên đối soát, tôi muốn đồng bộ lại lịch sử SePay theo khoảng thời gian để tìm giao dịch bị bỏ sót mà không nhân đôi khoản đã ghi.
43. Là nhân viên bán tour, tôi muốn danh sách tự cập nhật để xem kết quả mới nhất mà không chạy đồng bộ ngân hàng.
44. Là nhân viên thu tiền, tôi muốn thử lại khi mất phản hồi mà vẫn nhận đúng kết quả đã lưu để tránh lập trùng phiếu.
45. Là quản lý, tôi muốn xem thực thu, tổng tiền thu và biểu đồ từ các khoản thu còn hiệu lực để theo dõi dòng tiền thật.
46. Là quản lý, tôi muốn so sánh hai kỳ và xem năm hành trình có thực thu cao nhất để đánh giá đóng góp của từng hành trình.
47. Là nhân viên tài chính, tôi muốn đối soát muộn và hủy phiếu sai cập nhật đúng kỳ thực nhận theo giờ Việt Nam để đối chiếu được báo cáo với sao kê.
48. Là quản lý, tôi muốn phân biệt kỳ không có giao dịch với lỗi tải số liệu để tránh hiểu nhầm doanh thu bằng 0.
49. Là quản trị viên, tôi muốn cấp quyền xem, tạo và hủy yêu cầu theo vai trò để nhân viên chỉ thao tác trong phạm vi được giao.
50. Là quản trị viên, tôi muốn cấp quyền theo từng trang thanh toán với bốn cột Xem, Tạo, Sửa, Xóa như các trang khác.
51. Là quản lý, tôi muốn tra cứu ai thực hiện từng thay đổi và đâu là thao tác tự động để kiểm tra lịch sử thu tiền và xác nhận chỗ.
52. Là người phụ trách nhật ký, tôi muốn tra được thay đổi trạng thái bằng mã nội bộ để kiểm tra sự cố mà vẫn bảo vệ thông tin tài chính của khách.

## Hành vi mong muốn

### Danh sách và thao tác

- Trang **Yêu cầu thanh toán** hiển thị mỗi lần yêu cầu khách trả tiền trên một dòng. Trang **Giao dịch nhận tiền** hiển thị mỗi lần thực nhận trên một dòng, kể cả chuyển khoản chưa xác định được đơn. Liên kết cũ có `tab=transactions` chuyển đến trang giao dịch và giữ mã bản ghi nếu có.
- Từ **Tạo QR chuyển khoản**, nhân viên chọn đơn đặt tour có sẵn. Từ tab **Thanh toán** trong chi tiết đơn đặt tour, nhân viên xem các khoản liên quan và tạo yêu cầu cho chính đơn đó.
- Với chuyển khoản, nhân viên lấy mã QR để gửi khách. Hệ thống ghi nhận giao dịch qua SePay và áp dụng quy tắc đối soát chuyển khoản. Với tiền mặt, nhân viên có quyền ghi nhận số tiền đã nhận, người thu, thời điểm và ghi chú.
- Mỗi trang dùng bảng chung như Đơn đặt tour, có tìm kiếm, bộ lọc, ẩn hiện cột, phân trang, menu từng dòng và bảng chi tiết trượt từ bên phải. Máy chủ lọc và sắp xếp tăng hoặc giảm theo tiêu đề cột, bao gồm số tiền, trước khi phân trang. Đổi thứ tự đưa người dùng về trang đầu. Hỗ trợ tiếng Việt và tiếng Anh.
- Cho phép chọn nhiều dòng qua các trang và xuất CSV theo các cột đang hiển thị. Chỉ trang **Yêu cầu thanh toán** cho phép hủy hàng loạt các yêu cầu đang chờ. Nhân viên phải nhập lý do và xác nhận trước khi gửi một yêu cầu hủy chung.
- Xác nhận thanh toán và đối soát thực hiện từng giao dịch. Giữ lịch sử, không cho xóa dữ liệu thanh toán.
- Nếu trạng thái thay đổi trước khi hủy hàng loạt, bỏ qua các yêu cầu không còn đủ điều kiện, hủy các yêu cầu hợp lệ và thông báo số thành công, thất bại.

### Hai bảng thanh toán

Cả hai trang tìm theo mã thanh toán, mã đơn, tên người đặt, điện thoại hoặc email. Bảng Yêu cầu thanh toán cho sắp xếp theo số tiền, ngày tạo và hạn thanh toán. Bảng Giao dịch nhận tiền cho sắp xếp theo số tiền thực nhận và thời gian nhận. Cột ghép hiển thị mã thanh toán trước và mã đơn bên cạnh như cột mã đơn và mã chuyến ở trang Đơn đặt tour.

| Nội dung        | Yêu cầu thanh toán                                                                             | Giao dịch nhận tiền                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Cột mặc định    | Mã thanh toán / Mã đơn, Người đặt, Loại thanh toán, Phương thức, Số tiền, Ngày tạo, Trạng thái | Mã giao dịch, Mã thanh toán / Mã đơn, Người đặt, Phương thức, Số tiền thực nhận, Thời gian nhận, Trạng thái đối soát |
| Cột ẩn ban đầu  | Hạn thanh toán, Ngày thanh toán, Người tạo                                                     | Ngân hàng, Mã tham chiếu ngân hàng, Người thu                                                                        |
| Bộ lọc          | Loại thanh toán, Phương thức, Trạng thái, Ngày tạo, Ngày hết hạn                               | Phương thức, Trạng thái đối soát, Ngày giao dịch                                                                     |
| Trạng thái      | Chờ thanh toán, Thành công, Hết hạn, Đã hủy                                                    | Đã khớp, Cần đối soát, Đã đối soát                                                                                   |
| Thứ tự mặc định | Ngày tạo mới nhất trước                                                                        | Thời gian nhận mới nhất trước                                                                                        |

- Trang **Giao dịch nhận tiền** hiển thị số giao dịch cần đối soát ở đầu trang khi có khoản cần xử lý. Cho tìm thêm theo mã giao dịch, nội dung chuyển khoản và mã tham chiếu ngân hàng.
- Trang yêu cầu có **Tạo QR chuyển khoản** và **Ghi nhận tiền mặt**. Chỉ trang giao dịch có thêm **Đồng bộ giao dịch** theo khoảng thời gian. Chỉ hiện thao tác phù hợp với trạng thái, dữ liệu liên quan và quyền.
- Menu yêu cầu có **Xem chi tiết**, **Xem mã QR**, **Tải mã QR**, **Sao chép thông tin chuyển khoản**, **Cấp lại QR**, **Xem đơn đặt tour** và **Hủy yêu cầu**.
- Chi tiết yêu cầu có ba tab. **Tổng quan** hiển thị đơn, người đặt, khoản thu, trạng thái, QR, thông tin ngân hàng và thời hạn. **Giao dịch** liệt kê cả các lần chuyển thiếu, thừa hoặc trùng có liên quan. **Lịch sử** ghi thời điểm tạo, cấp lại QR, xác nhận, hủy, người thao tác và lý do.
- Menu giao dịch có **Xem chi tiết**, **Xem đơn đặt tour**, **Xem yêu cầu thanh toán**, **Ghép giao dịch**, **Đánh dấu đã xử lý** và **Hủy phiếu thu** tùy theo phương thức. Chi tiết hiển thị thông tin thu tiền, nội dung chuyển khoản nếu có, kết quả đối soát và lịch sử xử lý.

### Theo dõi thanh toán

- Khi mở chi tiết QR đang chờ, hiển thị đếm ngược đến hạn và kiểm tra trạng thái mỗi 5 giây. Dừng kiểm tra khi đóng chi tiết hoặc yêu cầu kết thúc. Khi thành công, thông báo cho nhân viên và làm mới trạng thái yêu cầu, danh sách và đơn liên quan.
- Tự làm mới danh sách mỗi 30 giây khi nhân viên đang xem trang. Chỉ thao tác **Đồng bộ giao dịch** mới yêu cầu tra cứu lại lịch sử SePay theo khoảng thời gian người dùng chọn.

### Đối soát chuyển khoản

- **Ghép giao dịch** cho tìm yêu cầu theo mã thanh toán, đơn hoặc khách hàng. Chỉ ghép giao dịch thực tế chưa sử dụng với yêu cầu đang chờ còn hạn, đúng số tiền, ngân hàng, tài khoản và môi trường khi khoản đó chưa thu thành công.
- **Đánh dấu đã xử lý** đóng việc đối soát mà không ghi nhận thêm tiền. Cả hai thao tác đều bắt buộc nhập lý do và lưu người xử lý, thời điểm, kết quả. Nhân viên không được tự nhập một giao dịch chuyển khoản để xác nhận đã nhận tiền.
- Cùng một giao dịch nhận lại qua webhook và đồng bộ chỉ ghi một lần. Nếu khách thực sự chuyển hai lần cho một khoản, giữ lần đã xác nhận thành công và đưa lần còn lại vào **Cần đối soát**. Áp dụng cả khi đã nhận tiền mặt, đã đổi số tiền, đã đóng hoặc thay thế khoản cần thu.
- Phân biệt **cấp lại QR cho cùng khoản** với **thay thế khoản cần thu**. Khi QR hết hạn nhưng ngân hàng ghi nhận đúng hạn, vẫn xác nhận giao dịch hợp lệ nếu khoản còn mở, chưa thu và đơn còn hiệu lực. Khi đó hủy QR thay thế đang chờ cho cùng khoản. Nếu khoản hoặc đơn đã bị hủy, giữ giao dịch thực nhận để đối soát, không tự xác nhận thêm tiền.

### Thu tiền theo đợt

- **Thanh toán toàn bộ** thu hết phần giá trị đơn chưa trả. **Đặt cọc** cho nhập số tiền hoặc tỷ lệ phần trăm. **Thanh toán bổ sung** cho nhập số tiền, mặc định là phần còn phải thu.
- Trước khi thu cọc, chỉ cho chọn **Đặt cọc** hoặc **Thanh toán toàn bộ**. Khi chọn đặt cọc, điền sẵn 30% giá trị đơn và cho phép chỉnh tỷ lệ hoặc nhập số tiền. Làm tròn đến 1 VNĐ rồi kiểm tra tiền cọc lớn hơn 0 và nhỏ hơn giá trị đơn. Mỗi đơn chỉ có một khoản cọc thành công còn hiệu lực. Sau khi thu cọc, chỉ chọn **Thanh toán bổ sung** hoặc **Thanh toán toàn bộ**.
- Đơn miễn phí đủ chỗ được xác nhận ngay khi tạo, hiển thị **Không cần thanh toán** và không tạo yêu cầu thu. Đơn đã xác nhận được thu phần còn thiếu cả trong và sau ngày khởi hành.
- Không giới hạn số đợt. Khi tạo yêu cầu hoặc thu tiền mặt, tổng tiền đã thu thành công, tiền đang chờ thanh toán và khoản mới không được vượt giá trị đơn. Hiển thị rõ phần đang chờ để nhân viên biết vì sao chưa thể yêu cầu thu thêm. Cấp lại QR cho cùng khoản chỉ tính một lần.
- Mỗi đợt là một khoản cần thu riêng. Đối soát từng giao dịch chuyển khoản theo số tiền của chính yêu cầu đó. Ví dụ, hai lần chuyển 1 triệu và 2 triệu cho cùng một QR 3 triệu vẫn cần đối soát.

### Thu tiền mặt và sửa sai

- **Ghi nhận tiền mặt** cho chọn đơn, loại thanh toán, số tiền, thời điểm nhận tiền (mặc định hiện tại) và ghi chú. Thời điểm nhận phải từ lúc tạo đơn đến hiện tại. Người thu là nhân viên đang đăng nhập. Một lần xác nhận tạo cả yêu cầu và giao dịch thành công, không cần tạo yêu cầu trước, sinh QR hay duyệt lần hai. Nếu thất bại, không lưu dở dang.
- Khi chuyển từ QR sang tiền mặt, hủy yêu cầu QR đang chờ của cùng khoản trước khi ghi nhận tiền mặt.
- **Hủy phiếu thu** chỉ áp dụng cho phiếu tiền mặt còn hiệu lực. Người có quyền hủy phiếu thu nhập lý do và xác nhận. Giữ phiếu gốc, hiển thị rõ phiếu đã hủy, người hủy, thời điểm và lý do. Không sửa số tiền trên phiếu gốc và không tạo khoản hoàn tiền.
- Loại phiếu đã hủy khỏi số đã thu, tính lại công nợ và cảnh báo khi phát sinh số tiền còn phải thu. Giữ nguyên trạng thái đơn và chỗ đã xác nhận. Cho phép lập phiếu mới để ghi nhận đúng số tiền.

### Trạng thái thanh toán và giữ chỗ

- Trong chi tiết đơn, hiển thị tổng giá trị đơn, số tiền đã thanh toán và số tiền còn phải thu. Mỗi khoản thu thành công còn hiệu lực chỉ được tính một lần. Yêu cầu đang chờ và giao dịch chưa ghép không làm giảm số tiền còn phải thu.
- Bổ sung cột và bộ lọc **Thanh toán** trên `/dashboard/bookings`. Với đơn có giá trị dương, hiển thị **Chưa thanh toán** khi chưa thu, **Thanh toán một phần** khi thu chưa đủ, **Đã thanh toán** khi thu đủ và **Thanh toán thừa** khi số đã thu vượt giá trị hiện tại của đơn.
- Khi thu đủ khoản cọc hoặc đủ toàn bộ giá trị đơn, Booking tự xác nhận đơn đang giữ chỗ còn hạn. Vẫn cho phép xác nhận thủ công. Thao tác xác nhận đơn không ghi nhận thêm tiền. Đơn đã xác nhận vẫn có thể còn khoản phải thu.
- QR mặc định có hiệu lực 15 phút. Nhân viên được tùy chỉnh thời hạn trong giới hạn giữ chỗ nếu đơn đang giữ chỗ. Hết hạn QR không hủy đơn còn hạn giữ chỗ. Có thể cấp mã mới cho cùng khoản chưa thu, giữ lịch sử mã cũ.
- Với đơn đã xác nhận, kể cả đơn khởi hành hôm nay, QR mặc định 15 phút và độc lập với hạn giữ chỗ cũ. Gia hạn giữ chỗ giữ nguyên hạn QR đã cấp. Nếu đổi chuyến rút ngắn hạn giữ chỗ, hủy các QR có hạn vượt mốc mới và cho phép cấp lại.
- Đơn chờ thanh toán chưa trả tiền khi hết hạn giữ chỗ sẽ bị hủy và trả chỗ. Tiền về sau khi đơn đã hủy cần đối soát. Không khôi phục đơn hoặc tự giữ lại chỗ.
- Nếu ngân hàng ghi nhận đúng hạn nhưng thông báo khi đơn đã hủy, giữ kết quả nhận tiền thực tế, cảnh báo nhân viên xử lý và giữ nguyên trạng thái đơn. Phân biệt thời điểm ngân hàng nhận tiền với thời điểm hệ thống nhận thông báo.

### Thay đổi giá trị và hủy đơn

- Khi giá trị đơn thay đổi, tính lại phần còn phải thu và trạng thái thanh toán, giữ lịch sử các giao dịch thành công. Nếu số đã thu vượt giá trị mới, cảnh báo số tiền thừa. Nếu tổng các yêu cầu đang chờ vượt phần còn được phép thu, lần lượt hủy từ yêu cầu mới nhất đến khi hợp lệ và cho phép tạo lại.
- Khi nhân viên hủy đơn đã nhận tiền, hiển thị số tiền đã thu trước khi xác nhận. Khi đơn bị hủy, tự hủy các yêu cầu đang chờ, giữ lịch sử và không tự hoàn tiền.

### Thực thu trên Tổng quan

- Dùng dữ liệu thật cho thẻ thực thu, tổng tiền đã thu, biểu đồ, so sánh kỳ trước và Top 5 hành trình theo thực thu. Xếp hạng theo các khoản thu gắn với đơn của từng hành trình. Bỏ nhãn dữ liệu mẫu tại các phần đã tích hợp, tạm ẩn tiền hoàn. Khi chưa có giao dịch, hiển thị 0 hoặc trạng thái trống. Khi lỗi, cho thử lại và không dùng số liệu mẫu thay thế.
- Cộng chuyển khoản đã xác nhận và phiếu tiền mặt còn hiệu lực. Bỏ qua yêu cầu đang chờ, giao dịch chưa ghép và giao dịch chỉ đánh dấu đã xử lý. Hủy đơn chưa hoàn tiền không làm giảm số đã thu. Tất cả khối tài chính áp dụng cùng quyền xem và cách tính.
- Theo ADR 0011, dùng giờ Việt Nam tại thời điểm ngân hàng ghi nhận hoặc thời điểm nhân viên thực nhận tiền mặt. Ghép muộn cộng vào kỳ nhận tiền. Khi hủy phiếu thu ghi sai, loại số tiền trên phiếu khỏi kỳ nhận tiền ban đầu. Tính lại cả kỳ so sánh nếu bị ảnh hưởng.

### Nhật ký và lịch sử

- Ghi nhận tạo yêu cầu, cấp lại QR, hủy đơn lẻ hoặc hàng loạt, thu tiền mặt, hủy phiếu, đối soát, đồng bộ giao dịch và tự động xác nhận đơn. Phân biệt nhân viên thực hiện với thao tác tự động. Áp dụng quy tắc Nhật ký hệ thống cho các lần nhận trùng và đồng bộ không phát sinh thay đổi.
- Giữ thông tin chi tiết và lý do do nhân viên nhập trong lịch sử nghiệp vụ. Nhật ký chung chỉ lưu thông tin được phép như mã nội bộ, tác nhân, thời điểm, thao tác, trạng thái và mã lý do. Loại bỏ số tiền, thông tin ngân hàng, nội dung chuyển khoản và ghi chú tự do.

## Quyết định triển khai

- **Dashboard** dùng chung bảng, thanh công cụ, bộ lọc khoảng ngày, phân trang, chọn dòng qua nhiều trang và bảng chi tiết của các trang quản trị. Giữ riêng bộ lọc của hai loại bản ghi. So sánh số tiền theo giá trị VNĐ và thời gian theo thời điểm thực tế trước khi định dạng để hiển thị.
- **BFF** xác thực quyền, kiểm tra dữ liệu HTTP và chuyển yêu cầu nghiệp vụ qua gRPC. Kết quả danh sách có các dòng của trang hiện tại và tổng số bản ghi sau lọc. Dữ liệu không ghép được với đơn vẫn xuất hiện trong danh sách giao dịch. Không suy đoán người đặt từ số tiền.
- **Booking và Payment** phân biệt mã đơn, khoản cần thu, mã thanh toán và mã giao dịch. Một đơn có nhiều khoản cần thu. Mỗi khoản có thể có nhiều lần cấp QR nhưng chỉ một yêu cầu đang chờ và tối đa một lần thu thành công còn hiệu lực. Cấp lại QR giữ nguyên khoản và số tiền. Khi thay đổi số tiền, đóng khoản cũ trước khi tạo khoản mới.
- **Chống trùng** theo ADR 0004 và ADR 0007. Thử lại cùng thao tác tạo sau khi mất phản hồi dùng lại khóa của thao tác đó. Việc nhận lại thông báo ngân hàng và việc khách chuyển tiền hai lần là hai trường hợp khác nhau. Kiểm tra lại số còn được thu, hiệu lực của khoản và quyền của người thao tác tại thời điểm ghi.
- **Cập nhật liên dịch vụ** dùng kết quả thanh toán qua Kafka theo ADR 0010. Booking kiểm tra hiệu lực đơn trước khi xác nhận chỗ. Khi sự kiện được gửi lại hoặc đến sai thứ tự, kết quả cũ không được ghi đè kết quả mới hơn.
- **Tổng quan và Nhật ký hệ thống** dùng thời điểm nhận tiền và thời điểm thao tác cho hai mục đích riêng. Thống kê xét hiệu lực khoản thu theo ADR 0011. Nhật ký giữ vết thao tác theo ADR 0008 ngay cả khi phiếu thu đã bị hủy.

## Quyền và contract liên quan

- Mỗi trang chỉ có một dòng trong nhóm Thanh toán. Giữ bốn cột Xem, Tạo, Sửa, Xóa. Không có quyền xóa lịch sử. Ô không hỗ trợ hiển thị dấu gạch ngang.
- **Yêu cầu thanh toán** dùng `UI:dashboard/payments` và `payment.read` để xem, xuất CSV và theo dõi công nợ. Tạo gồm tạo, cấp lại QR và thu tiền mặt. Sửa gồm hủy yêu cầu và hủy phiếu thu.
- **Giao dịch nhận tiền** dùng `UI:dashboard/transactions` và `payment.read` để xem, xuất CSV và xem thống kê thực thu. Sửa gồm đối soát và đồng bộ. Ghép vào yêu cầu cần thêm quyền Xem yêu cầu. Không tạo giao dịch trực tiếp.
- Cấp thao tác kèm quyền Xem tương ứng. Bỏ Xem thu hồi thao tác của trang đó. Quyền đọc dùng chung vẫn còn khi còn quyền Xem trang kia. Vai trò cũ có một phần quyền thao tác được hiển thị ở trạng thái chọn một phần, không tự động cấp thêm thao tác.
- Dashboard gọi BFF để đọc, tìm kiếm, lọc, sắp xếp và phân trang hai danh sách, xem lịch sử, tạo, cấp lại, hủy yêu cầu, ghi nhận và hủy phiếu thu, đối soát, đồng bộ và lấy thống kê. Hủy hàng loạt dùng một lần gọi API, kiểm tra trạng thái tại thời điểm ghi và trả kết quả từng yêu cầu.
- Booking quản lý đơn, giới hạn thu và chỗ giữ. Payment quản lý yêu cầu, giao dịch và hiệu lực của phiếu thu theo nguyên tắc tách yêu cầu khỏi giao dịch trong ADR 0007. Dùng cùng tham chiếu đơn cho các đợt, phân biệt từng khoản cần thu và từng lần cấp QR. Booking xử lý kết quả thanh toán để cập nhật đơn. Gửi lại thao tác hoặc nhận lại sự kiện không được cộng tiền hay xác nhận chỗ lần hai.
- Truyền người thực hiện cho các thao tác của nhân viên. Ghi nhật ký tại service sở hữu thay đổi theo ADR 0008.

## Quyết định kiểm thử

Kiểm tra hành vi mà nhân viên hoặc bên gọi API quan sát được. Đối chiếu phản hồi, trạng thái khi đọc lại, công nợ, chỗ đã xác nhận, số liệu Tổng quan và lịch sử. Tránh phụ thuộc vào thứ tự gọi hàm, cấu trúc bảng dữ liệu hoặc cách chia lớp.

### Kiểm thử chính qua HTTP của BFF

Dùng chung điểm vào HTTP của BFF cho thao tác nhân viên và webhook. Chạy Booking và Payment qua gRPC với PostgreSQL và Kafka thật trong môi trường kiểm thử tách biệt. Mô phỏng SePay để chủ động thay đổi giờ nhận tiền, giờ gửi thông báo và kết quả tra cứu lịch sử. Dùng lại cách dựng đơn và chuyến trong kiểm thử tích hợp Đơn đặt tour, cách gửi webhook và báo muộn của Payment, cùng cách đọc lịch sử của Nhật ký hệ thống.

1. **Từ đơn đến khoản thu.** Tạo đơn còn hạn, thu cọc, thu phần còn lại và đọc lại sau từng bước. Kiểm tra cả tiền mặt và chuyển khoản, đơn miễn phí, xác nhận thủ công, đổi giá, đổi chuyến, hủy phiếu và hủy đơn. Đối chiếu số chỗ và tiền sau mỗi thay đổi.
2. **Thời hạn và chống trùng.** Kiểm tra ngay trước, đúng và sau hạn QR hoặc hạn giữ chỗ. Chủ động đảo thứ tự thông báo, gửi lại webhook, chạy đồng bộ trùng khoảng, thử lại sau mất phản hồi và cho hai nhân viên cùng thu. So sánh kết quả khi cấp lại cùng khoản, đổi khoản hoặc chuyển sang tiền mặt.
3. **Danh sách và phân quyền.** Dùng dữ liệu nhiều hơn một trang, lọc kết hợp và sắp xếp hai chiều. Gọi thẳng API bằng vai trò thiếu từng quyền. Đổi trạng thái một dòng trước khi hủy hàng loạt và kiểm tra kết quả từng dòng. Đọc lại để chắc chắn thao tác bị từ chối không làm thay đổi tiền hoặc chỗ.
4. **Tổng quan và Nhật ký.** Dùng mốc giờ Việt Nam ở hai phía nửa đêm cuối tháng. Ghép muộn, hủy phiếu và so sánh hai kỳ theo cách kiểm thử Tổng quan hiện có. Đợi kết quả xử lý sự kiện trong thời hạn kiểm thử, đọc lại qua API và kiểm tra tác nhân, số lần ghi, quyền xem và dữ liệu nhạy cảm.

### Kiểm tra giao diện có chọn lọc

Dựa trên kiểm thử danh sách Đơn đặt tour, phân quyền và hiển thị Tổng quan hiện có. Chỉ kiểm tra riêng trên giao diện những hành vi HTTP không thể hiện đầy đủ, gồm thanh công cụ lọc, sắp xếp từ tiêu đề cột, bảng chi tiết, chọn dòng qua trang, CSV, hiển thị theo quyền, tiếng Việt và tiếng Anh, tải QR, sao chép, đếm ngược và thông báo. Điều khiển thời gian để kiểm tra chu kỳ 5 giây và 30 giây, kể cả lúc đóng chi tiết hoặc chuyển khỏi trang. Không lặp lại toàn bộ tình huống nghiệp vụ bằng trình duyệt.

## Tiêu chí nghiệm thu

- [x] Nhân viên mở trực tiếp từng trang từ nhóm Thanh toán và tìm kiếm nhanh. Khi chưa có dữ liệu, bảng hiển thị trạng thái trống.
- [x] Tạo yêu cầu chuyển khoản từ một trong hai màn hình đều cho phép lấy QR và xem lại đúng yêu cầu từ chi tiết đơn liên quan.
- [x] Khi nhân viên có quyền ghi nhận tiền mặt, một lần xác nhận tạo đủ yêu cầu và giao dịch thành công, đúng số tiền, người thu, thời điểm và ghi chú. Người thiếu quyền bị từ chối.
- [x] Đơn 10 triệu còn hạn nhận đủ cọc 30% thì tự xác nhận, hiện **Thanh toán một phần**, đã thu 3 triệu và còn phải thu 7 triệu. Thu thêm 2 triệu rồi 5 triệu thì đơn hiện **Đã thanh toán** và lọc được theo trạng thái này.
- [x] Với đơn 10 triệu đã thu 3 triệu và có yêu cầu đang chờ 2 triệu, nhân viên chỉ được yêu cầu thu thêm tối đa 5 triệu, kể cả khi hai người cùng thao tác.
- [x] QR hết hạn trước hạn giữ chỗ không làm mất chỗ. Cấp lại tạo mã mới cho cùng khoản. Khi chỉ còn 5 phút giữ chỗ, hạn QR không được vượt 5 phút.
- [x] Xác nhận đơn thủ công không thay đổi số tiền đã thu. Tiền về sau khi hủy đơn được đưa vào đối soát và không làm tăng số chỗ đã xác nhận.
- [x] Đơn đã thu 3 triệu giảm giá trị xuống 2 triệu thì cảnh báo thừa 1 triệu và còn phải thu 0 đồng. Khi hủy đơn, nhân viên thấy cảnh báo số tiền đã thu, lịch sử giao dịch được giữ lại và các yêu cầu đang chờ bị hủy.
- [x] Trên từng trang, khi lọc rồi sắp xếp số tiền từ trang thứ hai, bảng trở về trang đầu với thứ tự đúng trên toàn bộ kết quả lọc.
- [x] Chọn dòng ở hai trang rồi xuất CSV cho ra đúng các dòng đã chọn và cột đang hiển thị.
- [x] Hủy nhiều yêu cầu đang chờ cần lý do và xác nhận, chỉ gửi một lần tới API. Không thể hủy yêu cầu đã thành công, xác nhận tiền hàng loạt, đối soát hàng loạt hoặc xóa lịch sử.
- [x] Khi một trong ba yêu cầu vừa thành công trước lúc hủy, chỉ hủy hai yêu cầu còn chờ, báo hai thành công và một thất bại.
- [x] Hai bảng hiển thị đúng cột, bộ lọc, thứ tự mặc định và trạng thái đã nêu. Tìm được giao dịch chưa ghép bằng nội dung chuyển khoản. Số cần đối soát thay đổi sau khi xử lý.
- [x] Giao dịch thiếu mã chỉ được ghép khi đủ điều kiện và có lý do. Đánh dấu đã xử lý lưu lý do và người thao tác, không làm tăng số đã thu của đơn.
- [x] Xem từng trang độc lập trên menu, chi tiết và API. Người có Xem và Tạo yêu cầu có thể lấy QR và thu tiền mặt, không thể hủy, đối soát hoặc đồng bộ.
- [x] Đơn miễn phí chưa thu tiền không có thao tác tạo yêu cầu. Đơn đã xác nhận qua ngày khởi hành vẫn thu được phần còn thiếu. Gia hạn không kéo dài QR cũ. Đổi chuyến rút ngắn hạn giữ chỗ khiến QR vượt hạn bị hủy.
- [x] Đơn còn phải thu 6 triệu có hai QR chờ 4 triệu và 2 triệu theo thứ tự tạo. Nếu phần còn phải thu giảm xuống 5 triệu, chỉ hủy QR 2 triệu.
- [x] Khi khách đổi sang tiền mặt, QR chờ của khoản đó bị hủy trước khi ghi nhận tiền mặt. Nếu ngân hàng báo tiền sau khi đơn đã hủy, nhân viên thấy cảnh báo và đơn vẫn không chiếm chỗ.
- [x] Cọc mặc định 30%, thay đổi được theo tỷ lệ hoặc số tiền. Từ chối tiền cọc bằng 0, bằng hoặc vượt giá trị đơn sau làm tròn và khoản cọc thứ hai khi khoản đầu vẫn còn hiệu lực. Đơn miễn phí đủ chỗ được xác nhận ngay, không sinh giao dịch.
- [x] Không thể ghi nhận tiền mặt trước lúc tạo đơn hoặc trong tương lai. Người chỉ có quyền thu tiền mặt không thể hủy phiếu. Không thể hủy phiếu hai lần hoặc dùng thao tác này cho chuyển khoản.
- [x] Đơn 10 triệu đã xác nhận do ghi nhầm cọc tiền mặt 5 triệu. Khi hủy phiếu kèm lý do, số đã thu về 0, nhân viên thấy cảnh báo công nợ và đơn vẫn giữ chỗ đã xác nhận. Ghi lại đúng 3 triệu thì còn phải thu 7 triệu. Tra được cả hai phiếu, người hủy và thời điểm hủy.
- [x] Khi đã thu cọc tiền mặt 3 triệu rồi mới nhận thông báo chuyển khoản cùng khoản cọc, chỉ tính 3 triệu cho đơn, giao dịch ngân hàng cần đối soát. Gửi lại cùng thông báo không tạo thêm giao dịch.
- [x] Với khoản chưa thu còn mở, tiền chuyển đúng hạn theo QR cũ được báo sau khi cấp lại QR thì chỉ xác nhận một lần và hủy QR mới đang chờ. Nếu đã đổi số tiền và đóng khoản cũ thì giao dịch theo QR cũ cần đối soát.
- [x] Giao dịch lúc 23 giờ 59 phút ngày 31/12 theo giờ Việt Nam được ghép ngày 01/01 chỉ tăng thực thu tháng 12. Hủy phiếu tiền mặt của tháng 12 vào tháng 1 chỉ loại khoản đó khỏi tháng 12. Hủy đơn chưa hoàn tiền không làm giảm thực thu.
- [x] Thẻ, biểu đồ, kỳ so sánh và Top 5 theo thực thu dùng cùng dữ liệu thật. Không hiện tiền hoàn, không thay dữ liệu trống hoặc lỗi bằng dữ liệu mẫu và không lộ số liệu cho người thiếu quyền.
- [x] Chi tiết QR đang chờ đếm ngược, kiểm tra mỗi 5 giây và ngừng khi đóng hoặc kết thúc. Nhận tiền thành công hiện thông báo và cập nhật đơn liên quan. Danh sách tự cập nhật mỗi 30 giây khi đang xem và không gọi đồng bộ SePay.
- [x] Tra được các thao tác thanh toán và xác nhận đơn tự động trong Nhật ký hệ thống với đúng tác nhân. Lý do tự nhập chỉ xuất hiện trong lịch sử nghiệp vụ. Nhật ký chung không chứa số tiền, thông tin ngân hàng hoặc nội dung chuyển khoản.

## Ngoài phạm vi

- Khách tự đặt tour, tạo yêu cầu thanh toán trực tuyến hoặc tự quản lý thanh toán trên website.
- Nghiệp vụ hoàn tiền, thanh toán thẻ, ví điện tử và tích hợp thêm nhà cung cấp.
- Nhập tay giao dịch chuyển khoản, cộng dồn nhiều lần chuyển để khớp một QR, xác nhận tiền hoặc đối soát hàng loạt, xóa lịch sử thanh toán.

## Ghi chú

**Hủy yêu cầu** kết thúc một yêu cầu đang chờ. **Hủy phiếu thu** loại một lần ghi nhận tiền mặt sai khỏi công nợ và thực thu. **Hủy đơn** trả chỗ và ngừng yêu cầu thu còn chờ. Cả ba thao tác đều giữ lịch sử và không tự chuyển tiền cho khách.

## Câu hỏi nghiệp vụ còn mở

Không còn câu hỏi mở trong phạm vi 25 quyết định đã thống nhất về quản lý thanh toán nội bộ.
