# 05: Tìm kiếm và lọc thông tin tour

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Khách tìm theo từ khóa, chọn nhiều điểm đến, lọc thời lượng và chia sẻ kết quả. Backend áp dụng điều kiện trên toàn bộ tour công khai trước khi phân trang.

**Blocked by:** [02. Trang danh sách hành trình](02-public-tour-list.md), [04. Liên kết tour với điểm đến](04-tour-destinations.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 2, 3, 4, 5, 8, 9, 23 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 2, 5, 6, 7, 8 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Gõ “da lat” tìm và gợi ý được Đà Lạt theo tên tour và điểm đến. Tìm được tour cũ qua nhãn văn bản chưa liên kết. Gợi ý không làm lộ tour chưa công khai ở ngôn ngữ đang xem.
- [x] Tour qua ba điểm xuất hiện đúng một lần khi chọn bất kỳ một hoặc nhiều điểm trong ba điểm đó. Kết hợp với từ khóa và số ngày chỉ trả về các tour đồng thời thỏa điều kiện.
- [x] Với 13 tour khớp, tổng và hai trang lần lượt là 13, 12 và 1. Cùng điều kiện cho cùng kết quả khi tải lại, chia sẻ URL hoặc quay lại từ chi tiết.
- [x] Thanh tìm kiếm nằm trong banner. Dùng bộ lọc ngang trên desktop và ngăn trượt trên mobile. Từng thẻ điều kiện gỡ được riêng, xóa tất cả trả lại danh sách đầy đủ.
- [x] Khi không khớp, khách thấy gợi ý nới điều kiện. Khi tải lỗi, khách thử lại được với nguyên điều kiện đang chọn.
