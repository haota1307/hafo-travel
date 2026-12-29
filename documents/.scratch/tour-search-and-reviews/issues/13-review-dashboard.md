# 13: Dashboard quản lý đánh giá

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Nhân viên có quyền xem mở menu **Đánh giá**, xem thống kê, lọc danh sách và đối chiếu bài với đúng đơn đặt tour liên quan.

**Blocked by:** [03. Đánh giá từ đơn đặt tour](03-submit-review.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 25, 26 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Kiểm tra tổng số đánh giá, điểm trung bình và phân bố 1–5 sao bằng tập bài có điểm đã biết. Bài không công khai không tham gia tính điểm hoặc phân bố sao công khai.
- [x] Bảng theo giao diện Dashboard hiện có, gồm khách hàng, hành trình, số sao, nội dung, ngày gửi và trạng thái. Kiểm tra riêng và kết hợp các bộ lọc tour, sao, trạng thái, khoảng thời gian.
- [x] Mở một dòng thấy đúng nội dung, ảnh nếu có và đơn liên quan. Khi có nhiều đơn trên cùng chuyến, thông tin phải khớp với đơn dùng cho bài đó.
- [x] Người không có quyền xem không truy cập được trang hoặc dữ liệu qua API. Quyền xem đánh giá không cấp thêm quyền mở chi tiết đơn, phản hồi, kiểm duyệt hay sửa nội dung của khách.
