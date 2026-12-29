# 15: Kiểm duyệt đánh giá

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Người kiểm duyệt ẩn hoặc hiện lại bài có ghi nhận lý do. Chủ bài thấy lý do trong tài khoản và có thể sửa bài bị ẩn để được xem xét lại.

**Blocked by:** [08. Quản lý đánh giá cá nhân](08-my-reviews.md), [09. Hiển thị đánh giá công khai](09-public-reviews.md), [13. Dashboard quản lý đánh giá](13-review-dashboard.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 20, 21, 25, 27 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 17, 18, 19, 20 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Người có quyền kiểm duyệt ẩn bài, ghi lý do và kiểm tra trạng thái trên Dashboard. Chủ bài vẫn thấy bài và lý do. Website và API công khai không còn trả bài đó.
- [x] Chủ bài sửa bài đã ẩn thì trạng thái chuyển thành **Chờ duyệt lại**. Nội dung không tự công khai. Khi được duyệt và còn đủ điều kiện, bài hiển thị trở lại. Ghi nhận lý do khi hiện lại.
- [x] Với hai bài 5 và 3 sao, ẩn bài 3 sao làm điểm từ 4/5 còn 5/5 với một lượt. Xóa bài 5 sao còn lại thì hiện **Chưa có đánh giá**. Kiểm tra cả tổng lượt và phân bố sao trên hai ngôn ngữ.
- [x] Tài khoản chỉ có quyền xem hoặc phản hồi bị từ chối khi kiểm duyệt qua API. Người kiểm duyệt cũng không được sửa số sao và nội dung khách viết.
- [x] Khi chủ bài sửa một bài đang công khai, bài cập nhật trực tiếp với điểm mới. Chỉ nội dung sửa từ bài bị kiểm duyệt ẩn mới đi qua bước chờ duyệt lại.
