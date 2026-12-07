# Hành trình và lịch khởi hành

## Mục tiêu và phạm vi

Nhân viên tạo hành trình từ thông tin cơ bản, soạn trang giới thiệu theo mẫu Đà Lạt và quản lý các chuyến khởi hành của hành trình. Khách xem nội dung đã đăng, ngày đi và giá để gửi yêu cầu tư vấn.

## Hành vi mong muốn

- Form tạo hành trình nhận tên tiếng Việt, điểm đến và số ngày. Lưu một lần để tạo hành trình với slug cố định và bản nháp VI có giới thiệu mẫu cùng các mục theo ngày.
- Xem chi tiết mở bản xem trước trong dashboard. Sửa hành trình mở editor toàn màn hình, với cấu trúc trang, canvas sửa trực tiếp và bảng thuộc tính. Đầu trang cho chọn ảnh ghép hoặc ảnh rộng. Phần thân cho thêm, di chuyển và ẩn khối. Văn bản định dạng, ảnh, gallery, ảnh kèm chữ và lịch trình cho phép nhân bản độc lập. Khung giá và tư vấn lấy dữ liệu từ lịch khởi hành. Tour liên quan nằm cuối trang.
- VI/EN tự lưu nháp sau khoảng một giây ngừng sửa. Hoàn tác và làm lại giữ lịch sử riêng cho mỗi ngôn ngữ trong phiên. Bản xem trước desktop/mobile và trang công khai dùng chung renderer, ẩn khối trống và khối đã ẩn. Mở trang cũ chỉ ánh xạ bố cục trong bộ nhớ.
- VI và EN có bản nháp và bản đã đăng riêng. Lưu nháp giữ nội dung để chỉnh tiếp. Đăng chuyển đúng nội dung đang chỉnh sang bản công khai của ngôn ngữ đó. Cần tên, điểm đến, giới thiệu và ảnh đại diện để đăng. Xung đột phiên bản giữ nội dung trên form để người dùng xử lý.
- Một hành trình có nhiều chuyến. Chuyến có ngày đi, tổng số chỗ, giá VND mỗi khách và trạng thái Mở hoặc Đóng. Form mặc định Đóng, cho chọn cả hành trình nháp. Nghiệp vụ đặt chỗ hiện hiển thị qua yêu cầu tư vấn.
- Trang đã đăng lấy các chuyến Mở từ hôm nay theo ngày Việt Nam và xếp theo ngày đi. Giá Từ là giá thấp nhất trong các chuyến này. Khi danh sách trống, hiển thị Liên hệ báo giá. Form tư vấn nhận slug hành trình.
- Seed sáu hành trình công khai hiện có ở cả VI và EN, gồm URL, thẻ danh mục, ảnh, nội dung và thứ tự. Chạy lại seed giữ được dữ liệu đã chỉnh sửa. Lịch khởi hành bắt đầu từ dữ liệu người dùng nhập.
- Danh sách hành trình dùng menu thao tác, checkbox và bộ lọc trạng thái chung của dashboard. Có thể xem, sửa, xuất CSV các dòng đã chọn và xác nhận xóa một hoặc nhiều hành trình theo quyền.
- Hai danh sách hỗ trợ sắp xếp ở tiêu đề cột trên toàn bộ kết quả lọc trước khi phân trang. Ngày khởi hành trong dashboard hiển thị `dd/MM/yyyy`.
- Danh sách lịch khởi hành cho chọn nhiều dòng qua các trang, xuất CSV và xác nhận mở hoặc đóng hàng loạt các chuyến thuộc hành trình còn sử dụng. Menu từng chuyến cho đóng hoặc mở lại theo trạng thái hiện tại và cho xóa theo quyền.
- Xóa mềm ẩn hành trình khỏi danh sách quản trị, danh mục công khai và bộ chọn của lịch khởi hành. Các chuyến đã tạo được giữ trong danh sách lịch để tra cứu hoặc chuyển sang một hành trình khác.
- Xóa mềm một hoặc nhiều chuyến yêu cầu xác nhận, lưu thời điểm và người xóa, ẩn chuyến khỏi dashboard và loại khỏi ngày khởi hành và giá Từ trên trang hành trình.

## Quyền và contract liên quan

- Dashboard dùng quyền `UI:dashboard/tours` và `UI:dashboard/departures` cùng quyền đọc, tạo, sửa và đăng tương ứng trên API. Chọn hành trình từ màn lịch chỉ cần quyền đọc lịch. Upload dùng quyền Media hiện có.
- HTTP quản trị dùng `/tours`, `/tours/:id`, `/tours/:id/drafts/:locale`, `/tours/:id/publish/:locale`, `/departures`, `/departures/:id` và `/departures/tours`. HTTP công khai đọc `/public/tours` và `/public/tours/:slug` theo locale.
- `POST /tours/bulk-delete` dùng quyền `tour.delete` và áp dụng cùng một lần cập nhật Booking cho các ID đã chọn.
- `POST /departures/bulk-delete` dùng quyền `departure.delete` và xóa mềm tối đa 100 chuyến bằng một lần cập nhật Booking. Menu từng chuyến dùng cùng endpoint với một ID.
- `GET /tours` và `GET /departures` nhận `sortBy` và `sortOrder`. `PATCH /departures/bulk-status` dùng quyền `departure.update` và cập nhật trạng thái trong một thao tác Booking.
- BFF gọi Catalog và Departure qua Booking gRPC v1. Booking sở hữu dữ liệu trong PostgreSQL. Media xác nhận ID ảnh tải lên. Bản công khai chỉ đọc nội dung đã đăng của locale yêu cầu.
- Trường layout tùy chọn trong TourPage giữ kiểu đầu trang, trạng thái tour liên quan và danh sách khối có ID ổn định. Các mục tour có sẵn tham chiếu dữ liệu nghiệp vụ cùng trang. Các khối mới lưu nội dung riêng. Bản chi tiết quản trị trả cả chuyến đang mở và giá thấp nhất để xem trước.
- Mỗi trang có tối đa 40 khối. Request lưu hoặc đăng nhận tối đa 1 MiB JSON. Khi vượt dung lượng, editor giữ nội dung đang sửa và tự lưu lại sau khi người dùng rút gọn.

## Tiêu chí nghiệm thu

- [ ] Một lần tạo sinh đúng một hành trình và bản nháp VI. Mở lại builder thấy nội dung đã lưu.
- [ ] Lưu nháp giữ bản công khai hiện thời. Đăng VI và EN độc lập. URL của bản chưa đăng trả 404.
- [ ] Xung đột phiên bản và thao tác thiếu quyền bị từ chối. Không mất nội dung người dùng đang sửa.
- [ ] Đổi kiểu đầu trang, chèn, di chuyển, nhân bản và ẩn khối rồi tải lại giữ đúng nội dung. Các mục lục theo thứ tự hiển thị. Sửa khi đang lưu không mất lần gõ mới. Đăng yêu cầu mục giới thiệu đang hiển thị và có nội dung.
- [ ] Mở và đóng các chuyến cập nhật danh sách ngày, giá và giá Từ. Chuyến đã qua bị loại theo ngày Việt Nam.
- [ ] Hai locale của sáu URL seed và link tư vấn hoạt động. Chạy lại seed giữ nội dung đã chỉnh sửa.
- [ ] Lọc theo trạng thái áp dụng trên toàn bộ dữ liệu khớp từ khóa. Có thể chọn hành trình qua nhiều trang và xóa bằng một request. Trang công khai của hành trình đã xóa trả 404.
- [ ] Sắp xếp đổi thứ tự trên nhiều trang kết quả. Mở hoặc đóng lịch đã chọn bằng một request. Ngày khởi hành hiển thị đủ ngày, tháng và năm ở bảng, sheet và CSV.
- [ ] Menu từng chuyến đóng hoặc mở lại bằng API trạng thái hiện có. Xóa các chuyến đã chọn qua nhiều trang bằng một request. Chuyến đã xóa không xuất hiện trong danh sách, không mở được chi tiết và không tính vào giá Từ.
