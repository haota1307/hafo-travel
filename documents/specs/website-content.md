# Nội dung website

**Status:** resolved

## Mục tiêu và phạm vi

Người biên tập hiện thấy dữ liệu mẫu trong mục **Nội dung website**. Việc sửa nội dung công khai của Trang chủ, Trải nghiệm, Liên hệ, Điều khoản sử dụng và Chính sách bảo mật vẫn cần thay đổi mã nguồn hoặc bản dịch của ứng dụng.

Dashboard quản lý dữ liệu thật của năm **Trang có sẵn** và cho tạo thêm **Trang nội dung**. Người biên tập dùng page builder theo mẫu **Hành trình** để soạn, xem trước và đăng riêng từng ngôn ngữ. Khách đọc nội dung đã đăng tại URL theo ngôn ngữ đang xem. [Thuật ngữ nghiệp vụ](../../GLOSSARY.md)

### Câu chuyện người dùng

1. Là người biên tập, tôi muốn thấy các trang thật trong dashboard để biết nội dung nào đang được quản lý.
2. Là người biên tập, tôi muốn tìm theo tên hoặc đường dẫn để mở nhanh một trang.
3. Là người biên tập, tôi muốn lọc riêng trạng thái VI và EN để tìm các trang đã đăng VI nhưng còn nháp EN.
4. Là người quản lý nội dung, tôi muốn lọc theo Người phụ trách để theo dõi công việc của từng người.
5. Là người quản lý nội dung, tôi muốn sắp xếp kết quả, đổi số dòng mỗi trang và chọn cột hiển thị để rà soát danh mục.
6. Là người quản lý nội dung, tôi muốn xuất CSV cho các dòng đã chọn để chia sẻ danh sách cần xử lý.
7. Là người biên tập, tôi muốn tạo trang từ tên tiếng Việt để bắt đầu soạn một trang mới.
8. Là người biên tập, tôi muốn đưa năm Trang có sẵn vào cùng builder để sửa nội dung đã có trên website.
9. Là người biên tập, tôi muốn sửa văn bản và ảnh, thêm, di chuyển, nhân bản và ẩn khối để thay đổi bố cục.
10. Là người biên tập, tôi muốn xem trước trang trên desktop và mobile để kiểm tra bố cục trước khi đăng.
11. Là người biên tập, tôi muốn từng Bản nháp tự lưu để có thể đổi ngôn ngữ rồi tiếp tục chỉnh sửa.
12. Là người biên tập, tôi muốn giữ phần nội dung vừa nhập khi xảy ra xung đột để có thể xử lý thay đổi của hai người.
13. Là người có quyền đăng, tôi muốn đăng VI và EN độc lập để mỗi bản có thể lên website khi sẵn sàng.
14. Là người biên tập, tôi muốn thấy cả trạng thái đã đăng và dấu hiệu có bản nháp mới để biết phần sửa nào khách chưa thấy.
15. Là người biên tập, tôi muốn sửa một Thẻ trải nghiệm tại một nơi để Trang chủ và trang Trải nghiệm cùng dùng nội dung đã đăng.
16. Là khách truy cập, tôi muốn menu Hành trình và form tư vấn tiếp tục hoạt động sau khi trang được biên tập lại.
17. Là khách truy cập, tôi muốn mục lục pháp lý đi theo các đề mục hiện tại để tìm đúng phần cần đọc.
18. Là người biên tập, tôi muốn chọn Trang nội dung khi chèn liên kết để liên kết tự đi theo URL đang công khai của trang đích.
19. Là người biên tập, tôi muốn biết trang đích chưa đăng cùng ngôn ngữ để nhận ra khi liên kết chưa hoạt động trên website.
20. Là người biên tập, tôi muốn nhập URL ngoài để dẫn khách tới tài nguyên trên website khác.
21. Là người biên tập, tôi muốn chỉnh slug theo ngôn ngữ để URL phù hợp với tiêu đề của từng bản.
22. Là khách truy cập, tôi muốn URL cũ vẫn dẫn đến đúng trang sau khi slug đổi để dùng được liên kết đã lưu.
23. Là khách truy cập, tôi muốn bộ chuyển ngôn ngữ dẫn đến bản đã đăng để đọc đúng trang ở ngôn ngữ cần dùng.
24. Là người có quyền đăng, tôi muốn gỡ riêng một ngôn ngữ của trang tạo thêm để rút bản đó khỏi website.
25. Là người quản lý nội dung, tôi muốn lưu trữ trang tạo thêm và khôi phục về nháp để có thể dùng lại nội dung sau này.
26. Là người có quyền sửa, tôi muốn giao hoặc bỏ Người phụ trách để biết ai theo dõi cả hai ngôn ngữ của trang.
27. Là quản trị viên, tôi muốn cấp quyền thao tác qua vai trò để người dùng có đúng quyền cần thiết.

## Hành vi mong muốn

### Danh sách quản trị

- `/dashboard/content` dùng dữ liệu thật và các thành phần bảng dùng chung của Hành trình. Mỗi dòng hiển thị tên, đường dẫn, Người phụ trách và trạng thái riêng của VI, EN. Menu dòng mở chế độ xem hoặc sửa theo quyền.
- Tìm theo tên hoặc đường dẫn. Lọc theo Người phụ trách và hai bộ lọc **Trạng thái VI**, **Trạng thái EN**. Mỗi bộ lọc ngôn ngữ có **Chưa có bản dịch**, **Bản nháp** và **Đã đăng**. Bản đang công khai khớp **Đã đăng**, kể cả khi có bản nháp mới. Khi có bản nháp mới, cột trạng thái hiển thị cả hai thông tin.
- Sắp xếp theo tên, đường dẫn, Người phụ trách hoặc trạng thái VI/EN trên toàn bộ kết quả lọc trước khi phân trang. Cho đổi số dòng, chọn cột bằng menu **Hiển thị** và xuất CSV cho các dòng đã chọn bằng checkbox. Đăng, gỡ đăng và lưu trữ là thao tác trên từng trang.
- Chế độ xem **Đã lưu trữ** cho tìm và khôi phục Trang lưu trữ. Người có quyền sửa có thể chọn một tài khoản nội bộ đang hoạt động làm Người phụ trách hoặc bỏ phân công. Phân công áp dụng cho cả hai ngôn ngữ.

### Soạn và đăng trang

- Tạo trang từ tên tiếng Việt. Một lần tạo sinh một Trang nội dung và Bản nháp VI rồi mở builder. Builder dùng bố cục editor, canvas, khối nội dung chung và xem trước desktop/mobile theo mẫu Hành trình. Người biên tập sửa văn bản, ảnh, thêm, di chuyển, nhân bản và ẩn khối.
- Tự lưu Bản nháp và giữ nội dung đang soạn riêng theo ngôn ngữ. Xem trước dùng nội dung đang soạn. Khi lưu lỗi hoặc xung đột phiên bản, báo lỗi và giữ phần nội dung đang nhập. Khi đăng, dùng nội dung mới nhất đang soạn của ngôn ngữ đã chọn, kể cả khi một lượt tự lưu vẫn đang chạy.
- Bản nháp và Bản đã đăng có thể cùng tồn tại. Khách đọc Bản đã đăng của ngôn ngữ yêu cầu. Đăng một ngôn ngữ chỉ cập nhật bản công khai của ngôn ngữ đó. Quy trình biên tập dùng Bản nháp và Bản đã đăng.
- Cho gỡ đăng từng ngôn ngữ của trang tạo thêm và giữ nội dung để đăng lại. Lưu trữ rút cả hai ngôn ngữ khỏi website. Khôi phục đưa nội dung về nháp để người có quyền chủ động đăng lại. Năm Trang có sẵn được cập nhật bằng cách đăng bản mới.

### Trang có sẵn và nội dung dùng chung

- Chuyển cả VI và EN của năm Trang có sẵn sang trạng thái đã đăng với nội dung, URL và metadata hiện tại. Chạy lại quá trình chuyển dữ liệu giữ các chỉnh sửa đã thực hiện.
- Trong builder, cho sửa nội dung và sắp xếp bố cục của Trang có sẵn. Các khối chức năng bắt buộc duy trì hành vi công khai. Khối Hành trình nổi bật giữ điểm neo `#retreats` và đọc danh sách Hành trình đã đăng. Khối Liên hệ giữ form tư vấn, gồm hành trình, lịch khởi hành và số khách khi khách đến từ luồng chọn chuyến. Mục lục pháp lý sinh từ các đề mục của nội dung đã đăng. Các trang pháp lý lấy thông tin liên hệ từ Cài đặt website.
- Thẻ trải nghiệm được biên tập trên trang Trải nghiệm. Sau khi đăng một ngôn ngữ, cả Trang chủ và trang Trải nghiệm dùng nội dung thẻ mới của ngôn ngữ đó.

### URL và liên kết

- Trang tạo thêm dùng `/{locale}/pages/{slug}`. Builder gợi ý slug từ tiêu đề và cho chỉnh trước khi đăng. Mỗi ngôn ngữ có slug riêng. Khi đăng slug mới, URL cũ chuyển hướng vĩnh viễn đến URL mới của ngôn ngữ đó. Slug cũ được dành cho cùng trang để các liên kết đã chia sẻ vẫn dẫn đúng. [ADR về URL công khai](../adr/0001-website-content-public-urls.md)
- URL của ngôn ngữ chưa đăng trả `404`. Bộ chuyển ngôn ngữ dẫn đến các bản đã đăng. Metadata công khai chỉ liệt kê các URL ngôn ngữ đã đăng trong `hreflang`.
- Trình soạn cho chọn Trang nội dung làm đích hoặc nhập URL ngoài. Liên kết nội bộ lưu tham chiếu đến trang đích và dùng URL đã đăng của ngôn ngữ đang xem. Editor báo khi trang đích chưa đăng cùng ngôn ngữ. Trên website, phần chữ hiển thị dưới dạng văn bản và trở thành liên kết khi bản phù hợp được đăng.

## Quyền và contract liên quan

- Dùng quyền truy cập `UI:dashboard/content` và các nhóm thao tác **Xem**, **Tạo**, **Sửa**, **Đăng/Gỡ đăng**, **Lưu trữ/Khôi phục** qua ma trận vai trò hiện có. BFF kiểm tra quyền theo thao tác. Nâng cấp cấp đủ nhóm quyền cho quản trị viên hiện tại. Phân công Người phụ trách dùng quyền **Sửa**.
- BFF phục vụ luồng quản trị gồm danh sách và lựa chọn bộ lọc, chi tiết theo ngôn ngữ, tạo trang, lưu nháp, đăng và gỡ đăng theo ngôn ngữ, cập nhật phân công, lưu trữ và khôi phục. Danh sách nhận từ khóa, bộ lọc, sắp xếp và phân trang. Chi tiết trả trạng thái bản dịch và phiên bản phục vụ kiểm tra xung đột khi lưu hoặc đăng.
- Luồng đọc công khai trả nội dung đã đăng theo locale, URL theo ngôn ngữ và thông tin chuyển hướng khi truy cập slug cũ. Dashboard, xem trước và trang công khai dùng chung cách hiển thị các khối nội dung phù hợp với từng chế độ.
- BFF gọi mô-đun Nội dung website trong Identity qua gRPC. Identity sở hữu dữ liệu trang và bản dịch trong các collection MongoDB riêng. Dữ liệu Hành trình và lịch khởi hành trong khối chức năng đi qua luồng Booking hiện có. [ADR về nơi lưu dữ liệu](../adr/0002-website-content-data-ownership.md)

## Tiêu chí nghiệm thu

- [x] Năm Trang có sẵn xuất hiện trong dashboard với VI và EN đã đăng. Cả mười URL trả nội dung, metadata và chức năng hiện có sau khi chuyển dữ liệu. Chạy lại quá trình chuyển giữ bản đã được chỉnh sửa.
- [x] Tìm theo tên hoặc đường dẫn trả đúng trang. Khi lọc **VI đã đăng** và **EN bản nháp**, kết quả chỉ gồm các trang thỏa cả hai điều kiện. Nếu VI có bản nháp mới, dòng vẫn khớp **VI đã đăng** và báo có bản nháp mới.
- [x] Lọc theo Người phụ trách trả các trang được giao cho người đã chọn. Đổi hoặc bỏ phân công cập nhật danh sách khi mở lại.
- [x] Với dữ liệu nhiều trang, sắp xếp theo từng cột được hỗ trợ áp dụng trên toàn bộ kết quả lọc. Đổi số dòng và chọn cột hiển thị hoạt động. CSV chứa đúng các dòng đã chọn.
- [x] Tạo từ một tên VI sinh đúng một Trang nội dung và một Bản nháp VI. Khi chưa tạo bản EN, cột EN hiển thị **Chưa có bản dịch**.
- [x] Thêm, sửa, di chuyển, nhân bản và ẩn khối rồi mở lại builder cho thấy đúng Bản nháp đã lưu. Hai chế độ xem trước hiển thị nội dung đang soạn ở bố cục desktop và mobile.
- [x] Sửa và tự lưu VI rồi đổi sang EN giữ nội dung riêng của mỗi ngôn ngữ. VI đang công khai vẫn hiển thị Bản đã đăng trong khi soạn bản nháp mới.
- [x] Khi hai người lưu cùng một phiên bản của bản dịch, lượt lưu xung đột báo lỗi và giữ nội dung đang nhập. Bản đã lưu trước đó vẫn đọc được. Khi nhấn đăng trong lúc tự lưu, đúng nội dung mới nhất của ngôn ngữ được chọn lên website.
- [x] Đăng VI cập nhật đúng bản công khai VI. EN tiếp tục phục vụ bản EN đã đăng hoặc trả `404` khi chưa đăng. Bộ chuyển ngôn ngữ và `hreflang` chỉ đưa ra đường dẫn đã đăng.
- [x] Năm Trang có sẵn giữ đúng khối chức năng sau khi sửa bố cục. Menu Hành trình đến đúng `#retreats`, Hành trình nổi bật chỉ lấy các Hành trình đã đăng, form Liên hệ nhận đúng thông tin chuyến và số khách, và mục lục pháp lý đi theo các đề mục đã đăng.
- [x] Sau khi đăng một Thẻ trải nghiệm mới của VI, cả Trang chủ VI và Trải nghiệm VI hiển thị nội dung mới. Hai trang EN tiếp tục đọc nội dung đã đăng của EN.
- [x] Đăng slug mới cho VI chuyển hướng vĩnh viễn từ URL VI cũ và giữ URL EN của cùng trang. Trang khác bị từ chối khi dùng lại slug VI đã dành cho trang đó.
- [x] Liên kết nội bộ dẫn theo URL mới khi trang đích đổi slug. Khi trang đích chưa đăng cùng ngôn ngữ, editor báo và website hiển thị phần chữ dưới dạng văn bản. Sau khi bản phù hợp được đăng, liên kết dẫn đến đúng URL. URL ngoài đã nhập mở đúng đích.
- [x] Gỡ đăng VI của trang tạo thêm đưa URL VI về `404` và giữ bản EN đã đăng. Lưu trữ rút cả hai bản công khai, đưa trang vào chế độ xem **Đã lưu trữ** và giữ nội dung cho lần khôi phục. Khôi phục đưa trang về nháp và URL chỉ hoạt động sau khi đăng lại.
- [x] Yêu cầu gỡ đăng hoặc lưu trữ một Trang có sẵn bị từ chối. Đăng một bản mới của trang đó cập nhật nội dung tại URL hiện có.
- [x] Người chỉ có quyền xem mở được danh sách và chi tiết. Gọi trực tiếp thao tác ngoài quyền qua BFF bị từ chối. Phân công cho tài khoản nội bộ đang hoạt động được lưu, tài khoản ngoài điều kiện bị từ chối, và quyền thao tác đến từ vai trò của người dùng.

## Kiểm chứng

- Ưu tiên kiểm chứng qua luồng dashboard và URL công khai, từ soạn bản nháp đến nội dung khách thực sự đọc. Dùng trạng thái bảng, nội dung đã render, metadata và kết quả chuyển hướng để xác nhận hành vi ở cả hai ngôn ngữ. Các kiểm thử i18n của website là mẫu cho việc kiểm tra nội dung công khai theo locale.
- Dùng biên HTTP của BFF cho quyền, contract danh sách và tranh chấp phiên bản. Dùng các kiểm thử contract trang Hành trình và truy cập dashboard làm mẫu. Với lần sửa đang tự lưu, tham khảo kiểm thử phiên soạn Hành trình để tái hiện thứ tự lưu và đăng, rồi xác nhận bản đọc được qua giao diện tương ứng. [Spec Hành trình và lịch khởi hành](tours-and-departures.md)

## Ngoài phạm vi

Các hạng mục ngoài phạm vi gồm navigation động của header và footer, quy trình **Chờ duyệt** và xóa vĩnh viễn Trang nội dung.
