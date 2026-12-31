# 10: Nội dung website và Media

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Nhân viên lưu cài đặt website, quản lý Trang nội dung và tải ảnh. Khách truy cập đúng Bản đã đăng, đường dẫn và hình ảnh của từng ngôn ngữ.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Tách xử lý đường dẫn nội dung khỏi kiểm tra quyền sử dụng ảnh. Giữ logic riêng của từng loại URL nếu chúng có quy tắc khác nhau.
- [x] Đối chiếu xử lý URL, slug, liên kết nội bộ và ảnh với dữ liệu hợp lệ, sai định dạng và trùng đường dẫn. Chỉ thay regex bằng API chuẩn khi giữ nguyên tập đầu vào được chấp nhận.
- [x] Thử lưu Bản nháp, đăng, gỡ đăng, xóa và khôi phục. Kiểm tra kết quả tìm kiếm của quản trị và nội dung công khai theo từng ngôn ngữ sau thay đổi.
- [x] Tạo chữ ký tải ảnh và xác nhận ảnh qua môi trường thử hiện có. So sánh phản hồi, quyền sử dụng và hồ sơ media khi ảnh hợp lệ, thông tin không khớp hoặc nhà cung cấp báo lỗi.
- [x] Đọc lại cài đặt website và Nhật ký hệ thống sau một lần cập nhật hợp lệ và một lần bị từ chối. Giữ ranh giới dữ liệu giữa Identity và Media.

## Kết quả kiểm tra

9 bộ, 85/85 ca đạt, gồm website, cài đặt, nhật ký, Media, tạo tour và quyền. Năm ca hồi quy mới chạy cả trước và sau khi tách đường dẫn theo ngôn ngữ và điều kiện metadata Cloudinary. API nhà cung cấp được mô phỏng. Đã giữ cách chuẩn hóa slug khác nhau giữa trang nội dung và tour.
