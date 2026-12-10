# Trang tài khoản khách hàng

## Mục tiêu và phạm vi

Khách hàng dùng `/vi/account` hoặc `/en/account` để xem email, cập nhật họ tên và số điện thoại, khám phá tour và đăng xuất. Mục Tour đã đặt sẽ được triển khai khi hệ thống có dữ liệu đơn đặt tour.

## Hành vi mong muốn

- Trang dùng chung header, footer, bộ chuyển ngôn ngữ và giao diện public. Bố cục một cột trên điện thoại. Thông tin tài khoản được bảo vệ bằng cơ chế kiểm tra và khôi phục phiên hiện có.
- Khách sửa **Họ và tên** bằng một ô nhập và sửa hoặc xoá số điện thoại. Email chỉ đọc và bỏ qua khi dùng phím Tab. [Quy ước họ tên tài khoản](account-full-name.md)
- Khi lưu thành công, form hiển thị dữ liệu đã lưu và phiên cập nhật để form Liên hệ dùng tên, số điện thoại mới. Khi lưu lỗi, giữ dữ liệu đang nhập và hiển thị thông báo theo ngôn ngữ hiện tại.
- Nhân viên truy cập trực tiếp xem hồ sơ và liên kết tới trang quản trị được cấp quyền. Nút Khám phá hành trình dẫn đến danh mục tour ở trang chủ cùng ngôn ngữ. Đăng xuất đưa người dùng về trang chủ cùng ngôn ngữ.

## Quyền và contract liên quan

- `GET /user/me` cung cấp hồ sơ và trạng thái phiên. `PATCH /user/me/profile` yêu cầu phiên khách hàng và lấy ID người thao tác, ID hồ sơ từ cùng phiên.
- PATCH nhận ít nhất một trường trong `fullName`, `phoneNumber`. Tên được gửi phải có giá trị sau khi bỏ khoảng trắng đầu cuối. Bỏ qua trường nào thì giữ giá trị trường đó. `phoneNumber: ""` xoá số. Request có trường ngoài danh sách bị từ chối.
- BFF gọi RPC `UpdateCustomer` để dùng validation, lưu hồ sơ và audit hiện có. Response gồm `fullName` và `phoneNumber` nếu có.

## Tiêu chí nghiệm thu

- [ ] Hai locale dùng giao diện public, có liên kết danh mục tour và đăng xuất đúng locale. Người chưa đăng nhập được đưa tới trang đăng nhập. Nhân viên chỉ xem hồ sơ và dùng được liên kết quản trị khi có quyền.
- [ ] Khách sửa được họ tên và số điện thoại, xoá được số và thấy dữ liệu mới sau khi tải lại. Form Liên hệ đọc số mới. Hồ sơ cũ chỉ có một thành phần tên vẫn sửa được trường khác.
- [ ] Lỗi lưu giữ form đang nhập. BFF từ chối request thiếu phiên, sai vai trò, dữ liệu sai định dạng hoặc có trường ngoài contract. Một phiên chỉ cập nhật được hồ sơ của chính nó.
