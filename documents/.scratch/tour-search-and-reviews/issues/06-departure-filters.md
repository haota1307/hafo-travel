# 06: Lọc theo chuyến khởi hành

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Khách lọc theo khoảng ngày khởi hành, giá người lớn và chỗ trống. Từ mỗi thẻ, khách mở chi tiết với đúng chuyến phù hợp được chọn sẵn.

**Blocked by:** [02. Trang danh sách hành trình](02-public-tour-list.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 4, 5, 6, 7, 8, 9, 10 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 6, 7, 8, 9, 10 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ xét chuyến đang mở, chưa xóa, từ hôm nay theo giờ Việt Nam. Kiểm tra chỗ còn lại theo dữ liệu đặt và giữ chỗ hiện hành. Ngày đi, giá và chỗ phải khớp trên cùng một chuyến.
- [x] Chuyến 10/03 giá 3 triệu hết chỗ, chuyến 20/03 giá 5 triệu còn 10 chỗ. Chọn tháng 3, dưới 4 triệu và còn chỗ thì loại tour. Bỏ trần giá thì hiện giá từ 5 triệu và chọn chuyến 20/03.
- [x] Hai chuyến cùng ngày nhưng chỉ một chuyến trong ngân sách thì mở đúng ID chuyến đó. Nếu nhiều chuyến khớp, tour chỉ được tính một lần và giá từ là giá người lớn thấp nhất trong tập khớp.
- [x] Kiểm tra lại chuyến hiện thời trước khi đặt nếu giá hoặc chỗ đã thay đổi sau khi tìm. Tour chưa có lịch hiển thị **Liên hệ tư vấn** và bị loại khi lọc ngày, giá hoặc còn chỗ.
- [x] Sắp xếp theo giá hoặc ngày đi gần nhất trước khi lấy từng trang. Kiểm tra URL, nút gỡ từng điều kiện, xóa bộ lọc và thao tác trên điện thoại với cả ba điều kiện mới.
