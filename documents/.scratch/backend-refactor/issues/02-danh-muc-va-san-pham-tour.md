# 02: Danh mục và sản phẩm tour

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Nhân viên quản lý danh mục, lưu bản nháp và đăng hành trình theo ngôn ngữ. Khách tìm và xem đúng phiên bản đã đăng với cùng đường dẫn, thông tin và lựa chọn tour như trước.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Khi dọn mapper và truy vấn danh mục, giữ đúng trường trả về cho từng đối tượng. Tách xử lý bản nháp khỏi việc chọn phiên bản công khai khi chúng có trách nhiệm riêng.
- [x] Theo luồng từ DTO đến kết quả đọc lại, tách kiểm tra slug, ngôn ngữ và dữ liệu danh mục khỏi truy vấn. Chỉ dùng chung cách xử lý slug khi tập giá trị hợp lệ và kết quả chuẩn hóa trùng nhau.
- [x] Tạo và cập nhật hành trình bằng dữ liệu có dấu, slug hợp lệ, slug trùng và slug sai định dạng. Đối chiếu mã lỗi, dữ liệu lưu và phản hồi khi gửi lại cùng yêu cầu tạo.
- [x] Đọc lại bản nháp và bản đã đăng của từng ngôn ngữ qua BFF. Đối chiếu ảnh, nội dung, nhóm tuổi, mức giá và phạm vi hiển thị cho khách.
- [x] So sánh kết quả tìm kiếm, lọc, sắp xếp và phân trang trên cùng dữ liệu. Kiểm tra lựa chọn tour công khai vẫn dẫn tới đúng hành trình và lịch khởi hành.

## Kết quả kiểm tra

Hai bộ test HTTP tạo tour và lựa chọn tour công khai đạt 38/38 trên PostgreSQL thử nghiệm trước và sau khi tách quy tắc. Bao gồm ca mới về slug tiếng Việt khi phải thêm hậu tố và giới hạn độ dài, cùng ca đăng nội dung theo ngôn ngữ với khối ẩn. Giữ riêng cách chuẩn hóa slug của Identity do phạm vi ký tự khác Booking.
