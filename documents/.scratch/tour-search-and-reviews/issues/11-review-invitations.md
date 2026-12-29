# 11: Mời khách đánh giá

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Chủ tài khoản đủ điều kiện nhận thông báo trên website và có thể mở luồng đánh giá từ thư cảm ơn sau chuyến. Giữ cách xác định địa chỉ nhận thư hiện có.

**Blocked by:** [03. Đánh giá từ đơn đặt tour](03-submit-review.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 14, 15, 17 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 14, 21 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Lần đầu nhân viên xác nhận hoàn thành chuyến mới có đơn đủ điều kiện, thư cảm ơn có nút **Đánh giá hành trình** và tài khoản sở hữu đơn nhận được thông báo dẫn đến đúng đơn.
- [x] Đơn không có hành khách **Có mặt** hợp lệ không phát sinh lời mời đánh giá. Không tạo quyền đánh giá cho người chỉ nhận thư liên hệ.
- [x] Mở liên kết khi chưa đăng nhập phải qua xác thực. Tài khoản khác chủ đơn không xem được dữ liệu riêng hoặc gửi đánh giá thay. Kiểm tra lại điều kiện tại thời điểm mở.
- [x] Phát lại sự kiện hoàn thành hoặc mở rồi hoàn thành lại chuyến không nhân đôi lời mời. Bật tính năng với dữ liệu lịch sử không gửi email hay thông báo hồi tố.
