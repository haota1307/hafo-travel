# 17: Theo dõi thiếu thông tin trên Tổng quan

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Quản lý thấy hai chỉ số cần xử lý trong 7 ngày trên Tổng quan và mở đúng danh sách chuyến đã lọc.

**Blocked by:** [04](./04-passenger-manifest.md), [06](./06-meeting-details.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 4, 5, 36 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 1, 26, 30 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Theo giờ Việt Nam, nếu hôm nay 23/12 thì tính ngày khởi hành từ 23/12 đến hết 29/12, loại ngày 30/12. Tính cả chuyến đóng bán, loại chuyến Đã khởi hành. Đổi kỳ thống kê kinh doanh không thay đổi hai chỉ số.
- [x] Chuyến thiếu thông tin tập trung chỉ đếm một lần mỗi chuyến có đơn xác nhận và thiếu ngày, giờ, tên địa điểm hoặc địa chỉ. Chuyến chưa có khách xác nhận không được tính.
- [x] Hành khách thiếu thông tin cộng đúng số người thiếu họ tên hoặc nhóm tuổi trên các đơn xác nhận, kể cả chỗ chưa có tên. Một chuyến có nhiều người thiếu được tính theo số người.
- [x] Nhấn từng chỉ số mở Điều hành khởi hành với khoảng ngày và điều kiện tương ứng. Đối chiếu tổng với các chuyến hoặc số khách thiếu trên tất cả kết quả. Bổ sung thông tin rồi tải lại cho số liệu mới.
- [x] Kiểm tra trên Dashboard và qua BFF với các tổ hợp quyền. Chỉ hiển thị và truy vấn khi đủ quyền xem dữ liệu tương ứng. Không dùng số liệu mẫu khi API lỗi.
