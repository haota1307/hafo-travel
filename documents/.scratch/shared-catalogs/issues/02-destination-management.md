# 02: Hoàn thiện quản lý Điểm đến

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Nhân viên tra cứu nơi dùng điểm đến và quản lý vòng đời địa danh mà vẫn giữ liên kết hành trình, nhãn riêng và kết quả tìm kiếm công khai.

**Blocked by:** None (can start immediately)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 2, 3, 5, 6, 7, 9, 11, 12, 21, 38, 39 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 1, 7, 15, 18, 22, 23, 25 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Tìm theo tên VI hoặc EN, lọc theo trạng thái. Xem, thêm, sửa trên cùng bố cục có hai ngôn ngữ, mở bên phải trên máy tính và toàn màn hình trên điện thoại. Ẩn ảnh, để trống ô mô tả nếu không có dữ liệu và đóng ngay khi chưa lưu.
- [x] Đổi tên một điểm đến của hai hành trình. Tìm và lọc theo điểm đã cập nhật vẫn trả về cả hai hành trình. Giữ nhãn tùy chỉnh, liên kết bản nháp và bản đã đăng độc lập.
- [x] Cột Đang sử dụng đếm các hành trình liên kết. Nhấn số lượng để xem danh sách. API và giao diện chỉ trả chi tiết và đường dẫn của hành trình được phép xem.
- [x] Ngừng sử dụng ẩn điểm khỏi lựa chọn mới, giữ nhãn Đã ngừng sử dụng ở nơi liên kết và cho phép thay bằng điểm khác. Kích hoạt lại cho phép chọn mới.
- [x] Xóa điểm đang dùng qua giao diện hoặc HTTP bị chặn kèm lý do, liên kết còn nguyên. Xóa được điểm không còn tham chiếu. Giữ quy tắc kiểm tra trùng hiện có.
- [x] Tra nhật ký sau khi thêm, sửa, đổi trạng thái và xóa. Đối chiếu người thực hiện, thời gian và giá trị trước, sau với dữ liệu đọc lại.
