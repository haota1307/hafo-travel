# 16: Đồng bộ đánh giá khi mở lại chuyến

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Khi nhân viên mở lại chuyến đã hoàn thành, tạm ẩn các bài liên quan. Khi hoàn thành lại, xét lại điều kiện của từng đơn và giữ nguyên quyết định kiểm duyệt.

**Blocked by:** [15. Kiểm duyệt đánh giá](15-review-moderation.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 14, 21, 27, 28 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 17, 20, 21 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chuẩn bị bài công khai, bài bị ẩn có lý do, bài chờ duyệt lại và bài đã xóa. Mở lại chuyến thì không còn bài của chuyến đó trên trang công khai. Các chuyến khác của cùng tour vẫn được tính đúng.
- [x] Trong thời gian chuyến chưa hoàn thành lại, không cho gửi đánh giá mới dù đã qua ngày về. Việc tạm ẩn không xóa lý do kiểm duyệt hoặc biến bài chờ duyệt thành bài đã duyệt.
- [x] Hoàn thành lại với điểm danh hợp lệ thì chỉ khôi phục các bài trước đó công khai và còn đủ điều kiện. Bài bị ẩn, đang chờ duyệt lại hoặc đã xóa vẫn không xuất hiện.
- [x] Mở lại để sửa điểm danh, loại kết quả **Có mặt** cuối cùng của một đơn rồi hoàn thành lại. Đánh giá không còn đủ điều kiện vẫn bị ẩn dù đơn của người khác trên cùng chuyến có khách tham gia.
- [x] Đọc lại số lượt, điểm và phân bố sao sau mỗi lần thay đổi. Xử lý lại cùng kết quả không cộng trùng bài và không phát sinh thêm lời mời đánh giá.
