# Nội dung website

**Status:** ready-for-agent

## Mục tiêu và phạm vi

Dashboard đã quản lý năm **Trang có sẵn** và các **Trang nội dung** tạo thêm. Khi mở chi tiết, người biên tập phải cuộn trong một khung riêng và thiếu lối đi thẳng đến bản công khai hoặc màn sửa. Khi sửa, người biên tập dùng form và phải chuyển sang **Xem trước** để thấy bố cục trang. Hai màn này có cách thao tác khác với **Hành trình**.

Đồng bộ **Xem chi tiết** và **Sửa trang** của cả năm **Trang có sẵn** và các **Trang nội dung** tạo thêm theo màn tương ứng của **Hành trình**. Người biên tập đọc Bản nháp đã lưu trong dashboard, mở Bản đã đăng khi cần đối chiếu và sửa nội dung trực tiếp trong editor toàn màn hình. [Thuật ngữ nghiệp vụ](../GLOSSARY.md)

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
25. Là người quản lý nội dung, tôi muốn xóa mềm trang tạo thêm và tìm lại trong danh sách để có thể khôi phục về nháp.
26. Là người có quyền sửa, tôi muốn giao hoặc bỏ Người phụ trách để biết ai theo dõi cả hai ngôn ngữ của trang.
27. Là quản trị viên, tôi muốn cấp quyền thao tác qua vai trò để người dùng có đúng quyền cần thiết.

#### Đồng bộ màn xem và màn sửa

1. Là người có quyền xem, tôi muốn đọc Trang nội dung trong dashboard và cuộn toàn trang để rà soát các khối theo thứ tự hiển thị.
2. Là người biên tập, tôi muốn thấy Bản nháp đã lưu mới nhất và trạng thái đăng của VI hoặc EN để biết nội dung nào đang soạn và nội dung nào đã công khai.
3. Là người có quyền xem, tôi muốn mở Bản đã đăng của ngôn ngữ đang chọn ở tab mới để đối chiếu với nội dung khách đang đọc.
4. Là người có quyền sửa, tôi muốn đi từ **Xem chi tiết** sang **Sửa trang** ở cùng ngôn ngữ để tiếp tục công việc đang xem.
5. Là người biên tập, tôi muốn biết khi một ngôn ngữ chưa có bản dịch và chỉ tạo Bản nháp khi lưu nội dung đầu tiên để việc đổi ngôn ngữ không tạo bản trống.
6. Là người biên tập, tôi muốn chọn khối từ **Cấu trúc trang** trong editor toàn màn hình để đến đúng vị trí trên canvas.
7. Là người biên tập, tôi muốn sửa tiêu đề, nội dung chính và ảnh ngay trên canvas để nhìn thấy nội dung trong bố cục trang.
8. Là người biên tập, tôi muốn dùng **Thuộc tính** để chỉnh slug, mô tả, liên kết hoặc danh sách mục khi cần cấu hình chi tiết.
9. Là người biên tập, tôi muốn đổi vị trí khối bằng kéo thả hoặc nút lên/xuống để sắp xếp bằng chuột hoặc bàn phím.
10. Là người biên tập, tôi muốn di chuyển các khối chức năng bắt buộc và tiếp tục thấy chúng hoạt động để có thể đổi bố cục trang.
11. Là người biên tập, tôi muốn **Hoàn tác** và **Làm lại** theo từng ngôn ngữ để sửa một thao tác mà vẫn giữ tiến độ ở bản dịch còn lại.
12. Là người biên tập, tôi muốn xem nội dung đang soạn trên desktop và mobile rồi quay lại editor để tiếp tục chỉnh sửa.

## Hành vi mong muốn

### Danh sách quản trị

- `/dashboard/content` dùng dữ liệu thật và các thành phần bảng dùng chung của Hành trình. Mỗi dòng hiển thị tên, đường dẫn, Người phụ trách và trạng thái riêng của VI, EN. Menu dòng mở chế độ xem hoặc sửa theo quyền.
- Tìm theo tên hoặc đường dẫn. Lọc theo Người phụ trách và hai bộ lọc **Trạng thái VI**, **Trạng thái EN**. Mỗi bộ lọc ngôn ngữ có **Chưa có bản dịch**, **Bản nháp** và **Đã đăng**. Bản đang công khai khớp **Đã đăng**, kể cả khi có bản nháp mới. Khi có bản nháp mới, cột trạng thái hiển thị cả hai thông tin.
- Sắp xếp theo tên, đường dẫn, Người phụ trách hoặc trạng thái VI/EN trên toàn bộ kết quả lọc trước khi phân trang. Cho đổi số dòng, chọn cột bằng menu **Hiển thị** và xuất CSV cho các dòng đã chọn bằng checkbox. Đăng, gỡ đăng và xóa mềm là thao tác trên từng trang.
- Danh sách chính chỉ hiện các trang chưa xóa. Nút **Thùng rác** nằm bên phải **Hiển thị** và lọc riêng **Trang đã xóa**, gồm cả các trang lưu trữ trước đây. Mỗi trang trong Thùng rác có nhãn **Đã xóa** cạnh tên và có thao tác **Khôi phục** theo quyền. Người có quyền sửa có thể phân công tài khoản nội bộ đang hoạt động cho trang đang hoạt động. Phân công áp dụng cho cả hai ngôn ngữ.

### Xem chi tiết trang

- Chế độ `mode=view` dùng bố cục màn xem Hành trình trong dashboard. Nút quay lại và tiêu đề nằm trên một hàng riêng. Thanh bên dưới có bộ chuyển VI/EN, badge trạng thái, **Xem trang công khai** khi bản cùng ngôn ngữ đã đăng và **Sửa trang** khi người dùng có quyền sửa. Nội dung cuộn cùng dashboard.
- **Xem chi tiết** hiển thị Bản nháp đã lưu mới nhất của ngôn ngữ đang chọn. Khi Bản đã đăng và Bản nháp mới cùng tồn tại, thanh trạng thái hiển thị **Đã đăng · Có bản nháp mới**. **Xem trang công khai** mở Bản đã đăng ở tab mới.
- **Xem trang công khai** dùng URL của Bản đã đăng theo ngôn ngữ đang chọn, kể cả khi slug của Bản nháp đã đổi. Khi ngôn ngữ đang chọn chưa có Bản nháp, màn xem hiển thị **Chưa có bản dịch**. Người có quyền sửa có thể mở **Sửa trang** ở đúng ngôn ngữ để bắt đầu bản trống. Bản nháp được tạo ở lần lưu đầu tiên.

### Soạn và đăng trang

- Tạo trang từ tên tiếng Việt. Một lần tạo sinh một Trang nội dung và Bản nháp VI rồi mở builder.
- Năm Trang có sẵn và các Trang nội dung tạo thêm dùng editor toàn màn hình theo mẫu Hành trình. **Cấu trúc trang** nằm bên trái. Chọn một khối sẽ cuộn canvas đến khối đó. Người biên tập sửa tiêu đề, nội dung chính và ảnh ngay trên canvas. **Thuộc tính** chứa thông tin trang như tiêu đề, slug và mô tả, cùng các cấu hình chi tiết của khối như liên kết và danh sách mục.
- **Cấu trúc trang** hỗ trợ thêm khối và đổi thứ tự bằng kéo thả hoặc nút lên/xuống. Khối chức năng bắt buộc cho chỉnh nội dung và di chuyển. Các thao tác ẩn, nhân bản và xóa xuất hiện cho những khối cho phép. Editor có **Hoàn tác** và **Làm lại** riêng cho VI và EN trong phiên sửa.
- **Xem trước** hiển thị nội dung đang soạn ở bố cục desktop hoặc mobile. Quay lại chế độ sửa tiếp tục từ nội dung đang soạn.
- Tự lưu Bản nháp và giữ nội dung đang soạn riêng theo ngôn ngữ. Khi lưu lỗi hoặc xung đột phiên bản, báo lỗi và giữ phần nội dung đang nhập. Khi đăng, dùng nội dung mới nhất đang soạn của ngôn ngữ đã chọn, kể cả khi một lượt tự lưu vẫn đang chạy.
- Bản nháp và Bản đã đăng có thể cùng tồn tại. Khách đọc Bản đã đăng của ngôn ngữ yêu cầu. Đăng một ngôn ngữ chỉ cập nhật bản công khai của ngôn ngữ đó. Quy trình biên tập dùng Bản nháp và Bản đã đăng.
- Cho gỡ đăng từng ngôn ngữ của trang tạo thêm và giữ nội dung để đăng lại. Xóa mềm rút cả hai ngôn ngữ khỏi website và giữ Bản nháp. Khôi phục đưa trang về trạng thái đang hoạt động để người có quyền chủ động đăng lại. Năm Trang có sẵn được cập nhật bằng cách đăng bản mới.

### Trang có sẵn và nội dung dùng chung

- Chuyển cả VI và EN của năm Trang có sẵn sang trạng thái đã đăng với nội dung, URL và metadata hiện tại. Chạy lại quá trình chuyển dữ liệu giữ các chỉnh sửa đã thực hiện.
- Trong builder, cho sửa nội dung và sắp xếp bố cục của Trang có sẵn. Các khối chức năng bắt buộc duy trì hành vi công khai. Khối Hành trình nổi bật giữ điểm neo `#retreats` và đọc danh sách Hành trình đã đăng. Khối Liên hệ giữ form tư vấn, gồm hành trình, lịch khởi hành và số khách khi khách đến từ luồng chọn chuyến. Mục lục pháp lý sinh từ các đề mục của nội dung đã đăng. Các trang pháp lý lấy thông tin liên hệ từ Cài đặt website.
- Thẻ trải nghiệm được biên tập trên trang Trải nghiệm. Sau khi đăng một ngôn ngữ, cả Trang chủ và trang Trải nghiệm dùng nội dung thẻ mới của ngôn ngữ đó.

### URL và liên kết

- Trang tạo thêm dùng `/{locale}/pages/{slug}`. Builder gợi ý slug từ tiêu đề và cho chỉnh trước khi đăng. Mỗi ngôn ngữ có slug riêng. Khi đăng slug mới, URL cũ chuyển hướng vĩnh viễn đến URL mới của ngôn ngữ đó. Slug cũ được dành cho cùng trang để các liên kết đã chia sẻ vẫn dẫn đúng. [ADR về URL công khai](../adr/0001-website-content-public-urls.md)
- URL của ngôn ngữ chưa đăng trả `404`. Bộ chuyển ngôn ngữ dẫn đến các bản đã đăng. Metadata công khai chỉ liệt kê các URL ngôn ngữ đã đăng trong `hreflang`.
- Trình soạn cho chọn Trang nội dung làm đích hoặc nhập URL ngoài. Liên kết nội bộ lưu tham chiếu đến trang đích và dùng URL đã đăng của ngôn ngữ đang xem. Editor báo khi trang đích chưa đăng cùng ngôn ngữ. Trên website, phần chữ hiển thị dưới dạng văn bản và trở thành liên kết khi bản phù hợp được đăng.

## Quyền và contract liên quan

- Dùng quyền truy cập `UI:dashboard/content` và các nhóm thao tác **Xem**, **Tạo**, **Sửa**, **Đăng/Gỡ đăng**, **Xóa/Khôi phục** qua ma trận vai trò hiện có. Xóa mềm và khôi phục dùng quyền `website-content.archive` đã cấp. BFF kiểm tra quyền theo thao tác. Phân công Người phụ trách dùng quyền **Sửa**.
- BFF phục vụ luồng quản trị gồm danh sách và lựa chọn bộ lọc, chi tiết theo ngôn ngữ, tạo trang, lưu nháp, đăng và gỡ đăng theo ngôn ngữ, cập nhật phân công, xóa mềm và khôi phục. Dashboard gửi `archived=false` cho danh sách chính và `archived=true` cho Thùng rác. Mỗi chế độ áp dụng các bộ lọc, sắp xếp và phân trang cho tập kết quả tương ứng. Danh sách để chọn trang đích khi chèn liên kết chỉ gồm trang đang hoạt động. Chi tiết trả trạng thái bản dịch và phiên bản phục vụ kiểm tra xung đột khi lưu hoặc đăng.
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
- [x] Gỡ đăng VI của trang tạo thêm đưa URL VI về `404` và giữ bản EN đã đăng.
- [ ] Xóa mềm một trang tạo thêm rút cả hai bản công khai và giữ nội dung đã soạn. Trang chuyển từ danh sách chính sang **Thùng rác** và có nhãn **Đã xóa**. Khôi phục đưa trang về danh sách chính, giữ Bản nháp và URL chỉ hoạt động sau khi đăng lại. Thùng rác cũng hiển thị các trang đã lưu trữ trước đây.
- [x] Yêu cầu gỡ đăng hoặc xóa mềm một Trang có sẵn bị từ chối. Đăng một bản mới của trang đó cập nhật nội dung tại URL hiện có.
- [x] Người chỉ có quyền xem mở được danh sách và chi tiết. Gọi trực tiếp thao tác ngoài quyền qua BFF bị từ chối. Phân công cho tài khoản nội bộ đang hoạt động được lưu, tài khoản ngoài điều kiện bị từ chối, và quyền thao tác đến từ vai trò của người dùng.

### Đồng bộ giao diện với Hành trình

- [ ] Mở Trang có sẵn và Trang nội dung tạo thêm ở `mode=view` hiển thị tiêu đề, cụm VI/EN, badge và các nút theo bố cục màn xem Hành trình. Nội dung cuộn cùng dashboard. Người chỉ có quyền xem thấy nội dung và trạng thái tương ứng mà không có nút **Sửa trang**.
- [ ] Khi Trang chủ VI đã đăng một tiêu đề và có Bản nháp với tiêu đề mới, **Xem chi tiết** hiện tiêu đề mới và trạng thái **Đã đăng · Có bản nháp mới**. **Xem trang công khai** mở tiêu đề đã đăng. Với Trang nội dung tạo thêm có slug mới trong Bản nháp, nút vẫn mở URL của Bản đã đăng. Với ngôn ngữ chưa đăng, nút này được ẩn.
- [ ] Khi trang mới chỉ có VI, chọn EN ở màn xem hiển thị **Chưa có bản dịch**. Người có quyền sửa mở được editor EN trống. Chuyển tab hoặc quay lại trước khi nhập nội dung giữ nguyên trạng thái chưa có bản dịch. Lưu nội dung lần đầu tạo Bản nháp EN.
- [ ] Mở chế độ sửa của Trang có sẵn và Trang nội dung tạo thêm hiển thị editor toàn màn hình. Chọn khối trong **Cấu trúc trang** cuộn tới khối. Sửa được tiêu đề, nội dung chính và ảnh từ canvas. Mở **Thuộc tính** chỉnh được thông tin trang và cấu hình chi tiết của khối.
- [ ] Kéo thả và nút lên/xuống đều đổi được thứ tự khối. Khối **Hành trình nổi bật** và **Form tư vấn** có thể di chuyển và vẫn hiển thị đúng chức năng ở vị trí mới. Các nút ẩn, nhân bản và xóa chỉ xuất hiện cho những khối cho phép. **Hoàn tác** và **Làm lại** của EN chỉ tác động đến nội dung EN. **Xem trước** trên desktop và mobile hiển thị đúng nội dung đang soạn.

## Kiểm chứng

- Với phần đồng bộ giao diện, nghiệm thu qua luồng Nội dung website trong dashboard. Mở một Trang có sẵn và một Trang nội dung tạo thêm từ danh sách, đi qua **Xem chi tiết**, **Sửa trang**, **Xem trước** và **Xem trang công khai** khi đã đăng. Đối chiếu bố cục và thao tác với hai màn tương ứng của Hành trình, sử dụng các tiêu chí về quyền, ngôn ngữ và khối chức năng ở trên.
- Quan sát nội dung, trạng thái và thao tác người dùng thấy được. Kiểm thử truy cập dashboard và trang công khai hiện có là mẫu để xác nhận quyền truy cập và phân biệt nội dung theo ngôn ngữ. Dùng kiểm thử phiên soạn hiện có khi cần kiểm tra hành vi Hoàn tác/Làm lại, tự lưu hoặc đăng xen kẽ. Các thao tác trên canvas và kéo thả được kiểm chứng tại giao diện.
- Ưu tiên kiểm chứng qua luồng dashboard và URL công khai, từ soạn bản nháp đến nội dung khách thực sự đọc. Dùng trạng thái bảng, nội dung đã render, metadata và kết quả chuyển hướng để xác nhận hành vi ở cả hai ngôn ngữ. Các kiểm thử i18n của website là mẫu cho việc kiểm tra nội dung công khai theo locale.
- Dùng biên HTTP của BFF cho quyền, contract danh sách và tranh chấp phiên bản. Dùng các kiểm thử contract trang Hành trình và truy cập dashboard làm mẫu. Với lần sửa đang tự lưu, tham khảo kiểm thử phiên soạn Hành trình để tái hiện thứ tự lưu và đăng, rồi xác nhận bản đọc được qua giao diện tương ứng. [Spec Hành trình và lịch khởi hành](tours-and-departures.md)

## Ngoài phạm vi

Các hạng mục ngoài phạm vi gồm navigation động của header và footer, quy trình **Chờ duyệt** và xóa vĩnh viễn Trang nội dung.

Phần đồng bộ giao diện giới hạn ở hai màn quản trị. Các quy tắc URL công khai, quyền thao tác, API, nơi lưu dữ liệu và vòng đời Bản nháp/Bản đã đăng tiếp tục theo contract hiện hành.
