# 14: Phản hồi đánh giá

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Nhân viên có quyền phản hồi trả lời khách trên Dashboard. Khách đọc câu trả lời dưới đúng bài đánh giá, với tên đơn vị tổ chức.

**Blocked by:** [09. Hiển thị đánh giá công khai](09-public-reviews.md), [13. Dashboard quản lý đánh giá](13-review-dashboard.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 12, 26 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 19, 20 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Gửi phản hồi từ chi tiết đánh giá, tải lại Dashboard rồi mở trang hành trình ở VI và EN. Phản hồi hiển thị dưới đúng bài, tách biệt với nguyên văn nhận xét của khách.
- [x] Đăng phản hồi không thay đổi nội dung khách viết, số sao, tổng lượt hay điểm trung bình. Bài không công khai không làm lộ phản hồi qua danh sách công khai.
- [x] Tài khoản chỉ có quyền xem không thể phản hồi qua giao diện hoặc API. Quyền phản hồi không cho phép chỉnh bài của khách hoặc tự thực hiện kiểm duyệt.
