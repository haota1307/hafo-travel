# 03: Đánh giá từ đơn đặt tour

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Chủ đơn mở **Tour đã đặt**, chọn **Đánh giá hành trình** và gửi số sao cùng nhận xét tùy chọn. Hệ thống xác minh việc tham gia của đoàn và ghi nhận bài hợp lệ ngay khi gửi.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 14, 15, 16, 18 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 11, 12, 13, 15, 16 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đơn **Đã xác nhận** có ít nhất một hành khách **Có mặt** còn hiệu lực trên chính đơn và chuyến **Đã hoàn thành** cho phép chủ tài khoản gửi, kể cả khi đặt hộ.
- [x] API từ chối khách chưa đăng nhập, sai chủ đơn, đơn chưa xác nhận, chuyến mới qua ngày về hoặc thiếu điểm danh hợp lệ. Hai đơn cùng chuyến không dùng chung kết quả điểm danh.
- [x] Chấp nhận từ 1 đến 5 sao, kể cả khi để trống nhận xét hoặc nhập đúng 2.000 ký tự. Thiếu sao, điểm ngoài khoảng hoặc 2.001 ký tự bị từ chối cả ở giao diện và API. Form giữ nội dung để sửa.
- [x] Sau khi gửi, mở lại đơn thấy bài đã ghi nhận và có trạng thái công khai ngay. Yêu cầu bị từ chối không tạo bài.
- [x] Gửi đồng thời từ hai đơn hợp lệ của cùng tài khoản trên cùng chuyến chỉ ghi nhận một bài. Cùng khách ở chuyến khác của tour đó vẫn gửi được bài riêng.
