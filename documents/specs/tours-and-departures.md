# Hành trình và lịch khởi hành

## Mục tiêu và phạm vi

Nhân viên tạo hành trình từ thông tin cơ bản, soạn trang giới thiệu theo mẫu Đà Lạt và quản lý các chuyến khởi hành của hành trình. Khách xem nội dung đã đăng, ngày đi và giá để gửi yêu cầu tư vấn.

## Hành vi mong muốn

- Form tạo hành trình nhận tên tiếng Việt, điểm đến, số ngày và số đêm. Lưu một lần để tạo hành trình với slug cố định và bản nháp VI có giới thiệu mẫu cùng các mục theo ngày.
- Nhân viên nhập số ngày và số đêm tại form thông tin hoặc phần tóm tắt của trình biên tập. Cột Thời lượng, CSV, thẻ danh mục, kết quả tìm kiếm và khung đặt tour dùng cùng hai số theo ngôn ngữ hiển thị. Không cần nhập lại thời lượng dưới dạng chữ. Số đêm có thể bằng 0. Bộ lọc và cách tính ngày về vẫn dựa trên số ngày.
- Seed gắn mỗi hành trình mẫu với điểm đến chính trong danh mục cho bản nháp và bản đã đăng ở cả hai ngôn ngữ. Dùng lại điểm đến đã có, giữ nguyên giá, chuyến và nội dung do người dùng chỉnh sửa.
- Xem chi tiết mở bản xem trước trong dashboard. Sửa hành trình mở editor toàn màn hình, với cấu trúc trang, canvas sửa trực tiếp và bảng thuộc tính. Đầu trang cho chọn ảnh ghép hoặc ảnh rộng. Phần thân cho thêm, di chuyển và ẩn khối. Văn bản định dạng, ảnh, gallery, ảnh kèm chữ và lịch trình cho phép nhân bản độc lập. Khung giá và tư vấn lấy dữ liệu từ lịch khởi hành. Tour liên quan nằm cuối trang.
- VI/EN tự lưu nháp sau khoảng một giây ngừng sửa. Hoàn tác và làm lại giữ lịch sử riêng cho mỗi ngôn ngữ trong phiên. Bản xem trước desktop/mobile và trang công khai dùng chung renderer, ẩn khối trống và khối đã ẩn. Mở trang cũ chỉ ánh xạ bố cục trong bộ nhớ.
- VI và EN có bản nháp và bản đã đăng riêng. Lưu nháp giữ nội dung để chỉnh tiếp. Đăng chuyển đúng nội dung đang chỉnh sang bản công khai của ngôn ngữ đó. Cần tên, điểm đến, giới thiệu và ảnh đại diện để đăng. Xung đột phiên bản giữ nội dung trên form để người dùng xử lý.
- Một hành trình có nhiều chuyến. Chuyến có ngày đi, tổng số chỗ, trạng thái Mở hoặc Đóng và giá VND theo nhóm khách. Giá người lớn là bắt buộc. Giá trẻ em và em bé có thể để trống khi chưa công bố. Giá `0` là miễn phí. Form mặc định Đóng, cho chọn cả hành trình nháp. Chi tiết và CSV hiển thị đủ ba mức giá. Bảng lịch sắp xếp theo giá người lớn.
- Mốc tuổi trẻ em và người lớn là hai số nguyên dương theo thứ tự tăng dần. Tuổi tính vào ngày khởi hành. Em bé dưới mốc trẻ em, trẻ em từ mốc trẻ em đến dưới mốc người lớn. Nhân viên lưu hoặc xóa cả cặp mốc trong bảng thuộc tính của khung giá. Thay đổi áp dụng ngay cho cả hai ngôn ngữ đã đăng, độc lập với bản nháp nội dung. Hành trình chưa có mốc chỉ hiện tên nhóm khách.
- Trang đã đăng lấy các chuyến Mở từ hôm nay theo ngày Việt Nam và xếp theo ngày đi. Giá Từ là giá người lớn thấp nhất trong các chuyến này. Khung giá mặc định chọn chuyến đầu và một người lớn. Mỗi chuyến có một thẻ ghi ngày dạng `dd/MM/yyyy` và giá người lớn. Thẻ thêm thứ tự chuyến khi trùng ngày. Khách chọn theo ID và giữ số khách khi đổi ngày. Nếu nhóm có khách chưa có giá, hiển thị Liên hệ báo giá và vẫn cho gửi tư vấn. Nếu chưa có chuyến, dùng luồng tư vấn hành trình. Bản xem trước dùng chung khung giá và vô hiệu hóa nút gửi tư vấn.
- Luồng tư vấn chuyến chuyển sang trang Liên hệ cùng hành trình, chuyến, ngày và số khách theo nhóm. Trang đọc lại chuyến trước khi hiển thị. Booking xác nhận chuyến còn hợp lệ khi ghi phiếu, lưu mã, ngày và số khách để nhân viên tra cứu kể cả sau khi lịch thay đổi. Tổng tạm tính chỉ hiển thị cho khách. Khi chuyến không còn hợp lệ, khách có thể chọn lại hoặc chủ động gửi tư vấn chung và giữ thông tin đã nhập.
- Seed sáu hành trình công khai hiện có ở cả VI và EN, gồm URL, thẻ danh mục, ảnh, nội dung và thứ tự. Chạy lại seed giữ được dữ liệu đã chỉnh sửa. Lịch khởi hành bắt đầu từ dữ liệu người dùng nhập.
- URL công khai có dạng `/{locale}/retreats/{slug}-{publicId}`. Mỗi hành trình có một ID public ngắn được cấp một lần, dùng chung cho VI và EN. Slug lấy từ tiêu đề đã xuất bản của từng ngôn ngữ. Lưu nháp giữ URL đang public. Khi xuất bản tiêu đề mới, link mang tên cũ vẫn tìm đúng tour theo ID và chuyển đến URL hiện tại. URL công khai cũ dạng `/{locale}/{slug}` chuyển hướng vĩnh viễn đến URL mới của cùng ngôn ngữ.
- Danh sách hành trình dùng menu thao tác, checkbox và bộ lọc trạng thái chung của dashboard. Có thể xem, sửa, xuất CSV các dòng đã chọn và xác nhận xóa một hoặc nhiều hành trình theo quyền.
- Hai danh sách hỗ trợ sắp xếp ở tiêu đề cột trên toàn bộ kết quả lọc trước khi phân trang. Ngày khởi hành trong dashboard hiển thị `dd/MM/yyyy`.
- Danh sách lịch khởi hành cho chọn nhiều dòng qua các trang, xuất CSV và xác nhận mở hoặc đóng hàng loạt các chuyến thuộc hành trình còn sử dụng. Menu từng chuyến cho đóng hoặc mở lại theo trạng thái hiện tại và cho xóa theo quyền.
- Xóa mềm ẩn hành trình khỏi danh sách quản trị, danh mục công khai và bộ chọn của lịch khởi hành. Các chuyến đã tạo được giữ trong danh sách lịch để tra cứu hoặc chuyển sang một hành trình khác.
- Xóa mềm một hoặc nhiều chuyến yêu cầu xác nhận, lưu thời điểm và người xóa, ẩn chuyến khỏi dashboard và loại khỏi ngày khởi hành và giá Từ trên trang hành trình.

## Quyền và contract liên quan

- Booking và BFF bổ sung `durationNights` vào dữ liệu tạo tour, trang theo ngôn ngữ, tóm tắt và thẻ công khai. Bản cũ chưa có số đêm vẫn đọc được. Giữ nguyên quyền chỉnh sửa và đăng trang.

- Dashboard dùng quyền `UI:dashboard/tours` và `UI:dashboard/departures` cùng quyền đọc, tạo, sửa và đăng tương ứng trên API. Chọn hành trình từ màn lịch chỉ cần quyền đọc lịch. Upload dùng quyền Media hiện có.
- HTTP quản trị dùng `/tours`, `/tours/:id`, `/tours/:id/drafts/:locale`, `/tours/:id/publish/:locale`, `/departures`, `/departures/:id` và `/departures/tours`. HTTP công khai đọc `/public/tours` và `/public/tours/by-id/:publicId` theo locale, đồng thời giữ `/public/tours/:slug` cho link cũ và luồng tư vấn. Danh mục và chi tiết trả đường dẫn công khai, chi tiết trả thêm các đường dẫn theo ngôn ngữ đã đăng.
- `PATCH /tours/:id/guest-age-rules` dùng quyền `UI:dashboard/tours`, `tour.update` và `tour.publish`. Request nhận `guestAgeRules` gồm `childMinAge`, `adultMinAge` hoặc `null` để xóa cả cặp. Chi tiết quản trị và công khai trả mốc tuổi ngoài `TourPage`.
- `priceVnd` là giá người lớn. `childPriceVnd` và `infantPriceVnd` là giá tùy chọn. Payload cập nhật thiếu trường giữ giá hiện có, `null` xóa giá và `0` đặt giá miễn phí. Chuyến trong chi tiết hành trình trả ID, mã, ngày và các mức giá để chọn chuyến.
- `POST /inquiries` nhận `departureSelection` tùy chọn gồm ID chuyến, ngày đã chọn, locale và ba số lượng khách. Booking yêu cầu chuyến đúng hành trình, đúng ngày, còn Mở, chưa qua ngày và hành trình đã đăng ở locale tương ứng. Khi chuyến hết điều kiện, API trả `409` với mã `DEPARTURE_UNAVAILABLE`. Khách có thể chọn lại và gửi mà không phải chờ hết giới hạn gửi của request bị từ chối.
- `POST /tours/bulk-delete` dùng quyền `tour.delete` và áp dụng cùng một lần cập nhật Booking cho các ID đã chọn.
- `POST /departures/bulk-delete` dùng quyền `departure.delete` và xóa mềm tối đa 100 chuyến bằng một lần cập nhật Booking. Menu từng chuyến dùng cùng endpoint với một ID.
- `GET /tours` và `GET /departures` nhận `sortBy` và `sortOrder`. `PATCH /departures/bulk-status` dùng quyền `departure.update` và cập nhật trạng thái trong một thao tác Booking.
- BFF gọi Catalog và Departure qua Booking gRPC v1. Booking sở hữu dữ liệu trong PostgreSQL. Media xác nhận ID ảnh tải lên. Bản công khai chỉ đọc nội dung đã đăng của locale yêu cầu.
- Trường layout tùy chọn trong TourPage giữ kiểu đầu trang, trạng thái tour liên quan và danh sách khối có ID ổn định. Các mục tour có sẵn tham chiếu dữ liệu nghiệp vụ cùng trang. Các khối mới lưu nội dung riêng. Bản chi tiết quản trị trả cả chuyến đang mở và giá thấp nhất để xem trước.
- Mỗi trang có tối đa 40 khối. Request lưu hoặc đăng nhận tối đa 1 MiB JSON. Khi vượt dung lượng, editor giữ nội dung đang sửa và tự lưu lại sau khi người dùng rút gọn.

## Tiêu chí nghiệm thu

- [x] Tour 4 ngày 3 đêm hiển thị đủ thời lượng trên dashboard và website. Sửa số đêm và đăng trang cập nhật cả thẻ danh mục và chi tiết. Tour 1 ngày 0 đêm lưu được.
- [x] Sau khi chạy seed hai lần, sáu điểm đến của tour mẫu không trùng và từng bộ lọc điểm đến tìm được tour tương ứng ở cả VI và EN.

- [ ] Mỗi yêu cầu tư vấn theo chuyến có ít nhất một người lớn. Nút giảm dừng ở một người lớn. Nếu nhập thiếu hoặc nhập `0`, form báo lỗi và không gửi. API từ chối nhóm khách không có người lớn.
- [ ] Một lần tạo sinh đúng một hành trình và bản nháp VI. Mở lại builder thấy nội dung đã lưu.
- [ ] Lưu nháp giữ bản công khai hiện thời. Đăng VI và EN độc lập. URL của bản chưa đăng trả 404.
- [ ] Hai tour cùng tên có URL khác nhau. Hai bản dịch của một tour có cùng ID public và slug riêng. Nút VI/EN, canonical và `hreflang` dùng đúng URL đã đăng. Link cũ vẫn dẫn đến tour sau khi đổi tiêu đề. ID không tồn tại và tour đã xóa trả 404.
- [ ] Xung đột phiên bản và thao tác thiếu quyền bị từ chối. Không mất nội dung người dùng đang sửa.
- [ ] Đổi kiểu đầu trang, chèn, di chuyển, nhân bản và ẩn khối rồi tải lại giữ đúng nội dung. Các mục lục theo thứ tự hiển thị. Sửa khi đang lưu không mất lần gõ mới. Đăng yêu cầu mục giới thiệu đang hiển thị và có nội dung.
- [ ] Mở và đóng các chuyến cập nhật danh sách ngày, giá và giá Từ. Chuyến đã qua bị loại theo ngày Việt Nam.
- [ ] Hai locale của sáu URL seed và link tư vấn hoạt động. Chạy lại seed giữ nội dung đã chỉnh sửa.
- [ ] Lọc theo trạng thái áp dụng trên toàn bộ dữ liệu khớp từ khóa. Có thể chọn hành trình qua nhiều trang và xóa bằng một request. Trang công khai của hành trình đã xóa trả 404.
- [ ] Sắp xếp đổi thứ tự trên nhiều trang kết quả. Mở hoặc đóng lịch đã chọn bằng một request. Ngày khởi hành hiển thị đủ ngày, tháng và năm ở bảng, sheet và CSV.
- [ ] Menu từng chuyến đóng hoặc mở lại bằng API trạng thái hiện có. Xóa các chuyến đã chọn qua nhiều trang bằng một request. Chuyến đã xóa không xuất hiện trong danh sách, không mở được chi tiết và không tính vào giá Từ.
- [ ] Chuyến cũ giữ giá người lớn. Giá trống, miễn phí và thao tác xóa giá đi đúng qua HTTP, gRPC, PostgreSQL, sheet và CSV. Cập nhật bằng payload cũ giữ hai giá tùy chọn đã lưu.
- [ ] Lưu mốc tuổi áp dụng cho cả VI/EN. Người thiếu quyền đăng chỉ xem mốc. Tự lưu nội dung và đổi ngôn ngữ giữ mốc mới nhất.
- [ ] Hai chuyến cùng ngày chọn được độc lập. Đổi chuyến giữ số khách và cập nhật tổng tạm tính. Nhóm chưa có giá vẫn gửi tư vấn được. Tour chưa mở lịch dùng form tư vấn hành trình.
- [ ] Phiếu lưu đúng chuyến và số khách, giữ nội dung lịch đã gửi sau khi chỉnh hoặc xóa chuyến. Chuyến đổi ngày hoặc đóng giữa lúc gửi trả lỗi, form giữ dữ liệu và cho gửi lại. Form Liên hệ chung vẫn hoạt động.
