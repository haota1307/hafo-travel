# 10: Hình ảnh đánh giá

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Khách đính kèm ảnh thực tế khi viết hoặc sửa bài, có thể gỡ ảnh đã chọn. Người đọc lọc các bài có ảnh và mở ảnh lớn trên trang chi tiết hành trình.

**Blocked by:** [08. Quản lý đánh giá cá nhân](08-my-reviews.md), [09. Hiển thị đánh giá công khai](09-public-reviews.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 12, 18, 20 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 15, 16, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Gửi và mở lại bài có đúng 5 ảnh. Bài không đính kèm ảnh vẫn được chấp nhận. Tải ảnh qua Media với quyền của khách hàng.
- [x] Cả giao diện và API chặn ảnh thứ sáu khi tạo hoặc sửa. API từ chối gắn ảnh của tài khoản khác. Khi bị từ chối, giữ bản đã lưu và nội dung khách đang chỉnh để sửa lại.
- [x] Chủ bài gỡ hoặc thay ảnh rồi lưu. Mở lại bài từ tài khoản và trang công khai thấy đúng ảnh còn gắn với bài, xem lớn được từng ảnh.
- [x] Lọc **Có hình ảnh** kết hợp mức sao và xem thêm. Bài đã gỡ ảnh cuối cùng không còn khớp bộ lọc ảnh. Ảnh của bài không công khai không xuất hiện trong kết quả công khai.
