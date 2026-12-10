# Họ và tên tài khoản

## Mục tiêu và phạm vi

Khách hàng và nhân viên dùng một trường **Họ và tên** khi đăng ký, được mời hoặc chỉnh sửa tài khoản. Màn hình và dữ liệu tài khoản dùng tên này, gồm danh sách quản trị, người hỗ trợ, người phụ trách tư vấn, thông tin điền sẵn khi liên hệ và lịch sử thay đổi.

## Hành vi mong muốn

- Tên mới có từ 1 đến 201 ký tự sau khi bỏ khoảng trắng hai đầu. Hệ thống chấp nhận tên một từ và giữ thứ tự đã nhập khi đổi ngôn ngữ. Tài khoản Google mới ưu tiên tên đầy đủ của Google.
- Tài khoản cũ chưa có `fullName` dùng Họ rồi Tên theo thứ tự tiếng Việt đã dùng trong lịch sử quản trị và lời mời. Nếu chỉ có một thành phần, dùng thành phần đó. Công cụ chuyển đổi bổ sung `fullName` cho dữ liệu cũ và giữ nguyên tên đã có. Ứng dụng đọc được cả hồ sơ đã chuyển đổi và hồ sơ cũ.
- Danh sách khách lọc, sắp xếp và xuất dữ liệu theo tên đầy đủ. Phân công hỗ trợ, tư vấn và các thao tác quyền tài khoản tiếp tục dùng ID tài khoản. Nhật ký mới ghi một thay đổi họ tên, còn lịch sử cũ vẫn hiển thị được chi tiết đã lưu.

## Quyền và contract liên quan

- API tạo, cập nhật và đọc hồ sơ nhận hoặc trả `fullName` theo thao tác hiện có. Bỏ qua `fullName` trong PATCH giữ nguyên tên. Cập nhật đồng thời client, BFF và Identity. Dành riêng số trường gRPC cũ để tránh tái sử dụng. API tự cập nhật hồ sơ khách tiếp tục lấy ID từ phiên.
- MongoDB đọc `fullName` trước và ghép hai trường cũ khi cần. Khi ứng dụng ghi tên, MongoDB lưu nguyên một trường `fullName`. Công cụ chuyển đổi chạy lại được và giữ dữ liệu tên cũ để đối chiếu.

## Tiêu chí nghiệm thu

- [ ] Đăng ký, gửi lời mời và chỉnh sửa hồ sơ khách hoặc nhân viên đều có một ô họ tên. Tên có nhiều từ hoặc một từ được lưu và hiển thị đúng thứ tự ở VI và EN.
- [ ] Tài khoản cũ có đúng tên đầy đủ khi xem, tìm kiếm và chọn trong danh sách hỗ trợ. Tài khoản Google cũ chỉ có tên vẫn truy cập được. Tài khoản Google mới dùng tên đầy đủ từ Google khi có.
- [ ] Sửa riêng số điện thoại hoặc trường hồ sơ khác giữ tên hiện tại. Nhật ký mới có một dòng đổi họ tên và nhật ký cũ hiển thị được các dòng tách họ, tên.
- [ ] Chạy lại công cụ chuyển đổi giữ nguyên tên đã được nhập hoặc chuyển đổi. Quyền và luồng phiên tài khoản tiếp tục hoạt động.
