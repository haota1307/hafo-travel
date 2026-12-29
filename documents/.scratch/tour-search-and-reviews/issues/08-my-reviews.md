# 08: Quản lý đánh giá cá nhân

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Chủ đơn xem, sửa và xóa bài của mình từ **Tour đã đặt**. Chuyến cũ đã có dữ liệu xác minh vẫn cho phép đánh giá mà không giới hạn thời gian.

**Blocked by:** [03. Đánh giá từ đơn đặt tour](03-submit-review.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 16, 17, 20 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 13, 14, 15, 17, 18 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đơn cũ đủ điều kiện cho gửi đánh giá. Đơn cũ chỉ có ngày về đã qua nhưng thiếu xác nhận hoàn thành hoặc điểm danh hợp lệ không mở quyền.
- [x] Mở lại đơn, sửa bài từ 3 lên 5 sao và đổi nhận xét. Sau khi tải lại chỉ có một bài với nội dung mới. Kiểm tra giới hạn sao và 2.000 ký tự cả lúc sửa.
- [x] Xóa bài của mình rồi đọc lại danh sách và đơn. Bài đã xóa không còn xuất hiện hoặc đóng góp vào số bài công khai.
- [x] Thử đọc dữ liệu riêng, sửa hoặc xóa bằng tài khoản khác qua API. Yêu cầu bị từ chối và bài của chủ đơn giữ nguyên.
