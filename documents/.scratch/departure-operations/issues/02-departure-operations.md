# 02: Tra cứu chuyến điều hành

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên tìm chuyến từ Dashboard, mở đúng màn hình điều hành và xem trạng thái, thông tin chuyến cùng lịch sử theo quyền.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 1, 2, 35, 36 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 1, 26, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đặt Điều hành khởi hành ngay dưới Lịch khởi hành. Từ dòng lịch hiển thị trạng thái điều hành, chọn Điều hành mở đúng mã chuyến. Chuyến chưa từng điều hành bắt đầu ở Chuẩn bị.
- [x] Ngày gần nhất từ hôm nay theo giờ Việt Nam đứng trước. Tìm theo mã hoặc hành trình, lọc hành trình, khoảng ngày khởi hành, trạng thái và tra cứu cả chuyến đã qua hoặc đã đóng bán.
- [x] Hiện mã chuyến, hành trình, ngày khởi hành, số chỗ đã xác nhận trên sức chứa và trạng thái. Chi tiết và danh sách khớp nhau. Không dùng số liệu mẫu khi trống hoặc lỗi.
- [x] Tab Lịch sử chỉ hiển thị hoạt động của chuyến đang mở, gồm thời gian, tác nhân và nội dung. Chuyến chưa có hoạt động hiện trạng thái trống.
- [x] Thêm dòng Điều hành khởi hành trên bảng phân quyền. Kiểm tra quyền Xem cho menu, liên kết, truy cập trực tiếp và API BFF. Kiểm tra giao diện tiếng Việt và tiếng Anh.
