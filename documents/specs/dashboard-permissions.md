# Phân quyền dashboard theo trang

## Mục tiêu và phạm vi

Dùng một cấu hình chung cho menu, bảng phân quyền và quy tắc cấp, thu hồi của Identity. Giữ nguyên mã quyền, giao diện bốn cột, dữ liệu vai trò và các API hiện có.

## Hành vi mong muốn

- Mỗi trang có một dòng Xem, Tạo, Sửa, Xóa. Các màn hình con dùng quyền trang cha. Các thao tác đặc thù nằm trong một ô và vẫn được kiểm tra riêng.
- Cấp thao tác trên bảng kèm Xem của trang. Thu hồi Xem gỡ thao tác phụ thuộc, giữ quyền đọc mà trang khác còn dùng. Gỡ thao tác không tự gỡ quyền mở trang. Không tự hoàn thiện quyền của vai trò đang có một phần quyền.
- Giữ quyền mở trang riêng với quyền đọc dữ liệu cho vai trò cũ. Nếu thiếu quyền đọc, màn hình từ chối truy cập dữ liệu. Các quyền dùng chéo như tra cứu vai trò và tải ảnh không tự mở trang quản trị khác.
- Người có quyền sửa vai trò có thể cấp và thu hồi quyền của vai trò Quản trị trên bảng Phân quyền. Mã, tên, mô tả và trạng thái của vai trò Quản trị được bảo vệ. Vai trò Khách hàng được bảo vệ vì được gán tự động khi đăng ký.
- Lệnh kiểm tra so sánh cấu hình với route thật, quyền API, bản dịch, dữ liệu khởi tạo và mã phía client. CI chạy kiểm tra trên pull request và các nhánh tích hợp.

## Quyền và contract liên quan

BFF kiểm tra quyền trên từng endpoint. Identity áp dụng thay đổi quyền từ bảng. Các thao tác tương ứng một phần của ô cần đúng quyền thành phần. Chỉ đồng bộ danh sách mặc định của quản trị viên trong seed, không sửa dữ liệu đã lưu.

## Tiêu chí nghiệm thu

- [x] Menu, route và bảng phân quyền bao phủ cùng tập trang. Không có dòng cho thao tác.
- [x] Kiểm thử giao diện xác nhận quyền một phần và phân tách thanh toán, giao dịch.
- [x] Kiểm thử HTTP kiểm tra cấp, thu hồi, quyền dùng chung và yêu cầu bị từ chối khi thiếu quyền.
- [x] Kiểm thử HTTP cấp và thu hồi nhóm quyền Điều hành khởi hành cho Quản trị, đồng thời xác nhận các thao tác sửa thông tin vai trò hệ thống và yêu cầu thiếu quyền vẫn bị từ chối.
- [x] Kiểm tra tự động thất bại nếu thiếu trang, trùng quyền mở trang, mã không tồn tại hoặc bản sinh chưa cập nhật.
