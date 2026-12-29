# 12: Tích hợp đánh giá vào tìm kiếm

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Khách xem điểm và số lượt ngay trên thẻ hành trình, lọc theo sao và sắp xếp theo điểm của các đánh giá công khai trên toàn bộ danh sách.

**Blocked by:** [02. Trang danh sách hành trình](02-public-tour-list.md), [09. Hiển thị đánh giá công khai](09-public-reviews.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 4, 7, 9, 11, 13 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 6, 7, 8, 17, 18 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Thẻ và trang chi tiết cùng hiển thị điểm trung bình và số lượt công khai của tour trên VI/EN. Tour chưa có bài hiển thị **Chưa có đánh giá** và không khớp bộ lọc sao.
- [x] Lọc và sắp xếp trước phân trang. Dùng hơn 12 tour có điểm khác nhau để kiểm tra thứ tự và tổng kết quả. Giữ điều kiện sao và cách sắp xếp khi chia sẻ URL hoặc quay lại.
- [x] Đổi bài duy nhất từ 3 lên 5 sao. Tổng vẫn là một, điểm trên thẻ thành 5 và tour xuất hiện khi lọc 5 sao.
- [x] Với một bài 5 và một bài 3 sao, điểm là 4. Khi bài 3 sao không công khai, điểm lên 5. Khi không còn bài nào, thẻ và bộ lọc không dùng điểm cũ. Kiểm tra bằng dữ liệu bài ở các trạng thái tương ứng.
- [x] Kiểm tra bộ lọc sao trên desktop và mobile, gỡ riêng điều kiện sao và xóa toàn bộ. Mỗi tour khớp chỉ xuất hiện một lần dù có nhiều bài.
