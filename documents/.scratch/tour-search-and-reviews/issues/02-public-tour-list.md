# 02: Trang danh sách hành trình

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Khách mở danh sách riêng từ website VI/EN, duyệt các thẻ hành trình theo trang và mở đúng chi tiết tour. Các bộ lọc và thông tin đánh giá được bổ sung ở những ticket tiếp theo.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 1, 5, 9 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 4, 5, 6, 7 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Menu **Hành trình**, nút **Khám phá hành trình** và liên kết xem toàn bộ tour mở danh sách đúng ngôn ngữ trên desktop và mobile. URL chi tiết hiện có vẫn hoạt động.
- [x] Với 13 tour đã đăng ở ngôn ngữ đang xem, BFF trả tổng 13 và lần lượt 12 rồi 1 tour ở hai trang. Không trả bản nháp, tour đã xóa hoặc chỉ đăng ở ngôn ngữ khác.
- [x] Banner và thẻ dọc dùng phong cách website hiện có. Thẻ hiển thị ảnh, tên, điểm đến, thời lượng, ngày đi và giá từ theo dữ liệu có sẵn. **Xem hành trình** mở đúng tour.
- [x] Kiểm tra lưới 3, 2 và 1 cột trên desktop, tablet và điện thoại. Phân biệt khung chờ, danh sách trống và lỗi tải có thể thử lại.
- [x] Mở liên kết trang 2 trong phiên khác hoặc quay lại từ chi tiết vẫn ở trang 2. Các nơi dùng danh sách cho nhãn tour và hành trình liên quan vẫn tìm được tour ngoài trang đầu.
