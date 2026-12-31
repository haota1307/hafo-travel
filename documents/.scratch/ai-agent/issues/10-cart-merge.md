# 10: Gộp giỏ khi đăng nhập

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách đã chọn chuyến trước khi đăng nhập mở được giỏ hợp nhất sau khi đăng nhập. Với lịch trùng, khách biết số người nào đang được giữ và có thể tự điều chỉnh.

**Blocked by:** [09. Giỏ tài khoản trên nhiều thiết bị](09-account-cart.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 22, 23 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 12 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Giỏ vãng lai có chuyến A và B, giỏ tài khoản có B và C. Sau đăng nhập, tài khoản có A, B và C, mỗi lịch đúng một dòng. Hai lịch cùng ngày nhưng khác chuyến vẫn được giữ riêng.
- [x] Nếu B có số khách khác nhau, giữ số người theo từng nhóm trong giỏ tài khoản, hiển thị thông báo để khách biết và cho phép họ cập nhật.
- [x] Áp dụng quy tắc kiểm tra khi thêm chuyến vào giỏ. Không tự chấp nhận giá mới hoặc ghi chuyến thiếu chỗ. Lặp lại thao tác gộp không nhân đôi chuyến hoặc cộng số khách.
- [x] Thiết bị khác đăng nhập cùng tài khoản đọc lại được giỏ đã gộp. Việc gộp chỉ áp dụng cho giỏ của tài khoản đang đăng nhập.
- [x] Kiểm thử giỏ trước và sau đăng nhập qua BFF, Booking và client với giỏ trống, giỏ có chuyến trùng, chuyến khác cùng ngày và một lần gộp lặp lại.
