# 09: Hiển thị đánh giá công khai

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Khách xem đánh giá đã xác minh trên trang chi tiết hành trình, trước phần **Hành trình liên quan**. Website VI và EN dùng chung điểm và giữ nguyên ngôn ngữ bài viết.

**Blocked by:** [03. Đánh giá từ đơn đặt tour](03-submit-review.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 11, 12, 13, 19 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 16, 17, 18 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Bài hợp lệ xuất hiện ngay với ảnh đại diện, tên che một phần như **Nguyễn Văn H.**, nhãn **Đơn đặt tour đã xác minh**, thời gian, số sao và nhận xét nếu có.
- [x] Kiểm tra phản hồi API công khai và giao diện ở cả hai ngôn ngữ. Không lộ họ tên đầy đủ, email, số điện thoại hay mã đơn. Chỉ trả bài công khai của hành trình đang xem.
- [x] Hai bài 5 và 3 sao cho điểm 4/5, tổng 2 và phân bố đúng từng mức 1–5. Khi chỉ còn bài 5 sao công khai, điểm là 5/5 với một bài. Khi không có bài công khai, hiện **Chưa có đánh giá**.
- [x] Thử bộ lọc theo sao, sắp xếp mới nhất, điểm cao nhất, thấp nhất và **Xem thêm đánh giá**. Không lặp bài hoặc trộn kết quả của tour khác khi tải thêm.
- [x] Khi số sao của một bài công khai thay đổi, điểm và phân bố trên VI/EN phản ánh số sao mới mà không tăng tổng số bài.
