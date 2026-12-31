# 09: Giỏ tài khoản trên nhiều thiết bị

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách đăng nhập quản lý giỏ tài khoản từ trang hành trình và đọc lại kết quả trên thiết bị khác. Booking lưu giỏ theo chủ tài khoản do BFF xác định.

**Blocked by:** [08. Giỏ vãng lai trên trang tour](08-guest-cart.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 17, 18, 19, 20, 22, 34 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 9, 10, 11, 12, 17, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Thêm một chuyến trên thiết bị thứ nhất và mở giỏ trên thiết bị thứ hai bằng cùng tài khoản thì thấy đúng lịch và số khách từng nhóm.
- [x] Thêm lại cùng lịch chỉ cập nhật một dòng sau khi xác nhận. Sửa hoặc xóa trên một thiết bị được phản ánh khi đọc lại trên thiết bị khác. Hai chuyến cùng ngày vẫn độc lập.
- [x] Khi giá đổi, khách phải xác nhận lại tổng mới. Thiếu chỗ hoặc lỗi kiểm tra không làm mất lựa chọn cũ. Thao tác giỏ không giữ chỗ và vẫn dùng được khi AI gián đoạn.
- [x] Đăng xuất hoặc đổi tài khoản không để lộ giỏ của tài khoản trước. Yêu cầu đọc, sửa hoặc xóa giỏ của người khác bị từ chối và dữ liệu của chủ giỏ không đổi.
- [x] Kiểm thử qua HTTP BFF và gRPC Booking bằng hai tài khoản thử. Đọc lại giỏ sau từng thao tác, gồm cả yêu cầu sai quyền, và đối chiếu kết quả trên client.
