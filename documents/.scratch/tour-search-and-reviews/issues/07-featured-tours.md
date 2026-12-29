# 07: Quản lý hành trình nổi bật

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Người biên tập chọn và sắp thứ tự tour trong khối **Hành trình nổi bật** trên trang chủ. Khách xem tối đa ba tour giới thiệu và mở danh sách đầy đủ theo thứ tự ưu tiên.

**Blocked by:** [02. Trang danh sách hành trình](02-public-tour-list.md), [06. Lọc theo chuyến khởi hành](06-departure-filters.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 1, 7, 24 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 3, 4, 10 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chọn ba tour, kéo thả đổi thứ tự và xem trước. Không lưu được lựa chọn thứ tư. Quyền chỉnh sửa và đăng trang chủ vẫn được kiểm tra ở API.
- [x] Lưu nháp không đổi trang công khai. Đăng VI cho kết quả đúng thứ tự, cấu hình EN được giữ riêng.
- [x] Khi chưa chọn đủ hoặc một tour không còn công khai, bù bằng tour đã đăng cùng ngôn ngữ, ưu tiên còn chỗ và không trùng. Nếu chỉ có hai tour hợp lệ thì hiện hai.
- [x] Trang chủ giữ bố cục giới thiệu và hiển thị đúng tổng số tour đã đăng tại phần thống kê. **Xem tất cả hành trình** dẫn đến danh sách đúng ngôn ngữ.
- [x] Kiểm tra thứ tự mặc định trên toàn bộ danh sách trước khi phân trang. Tour nổi bật còn chỗ đứng đầu, tiếp theo là tour còn chỗ theo ngày gần nhất, tour hết chỗ, rồi tour chưa có lịch. Khi khách chọn cách sắp xếp khác, dùng lựa chọn đó.
