# 13: Bỏ đúng dòng sau khi tạo đơn

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khi Booking tạo đơn mới thành công, khách thấy đúng lựa chọn đã đặt rời khỏi giỏ tài khoản. Kiểm tra được bằng luồng tạo đơn hiện có ngay cả khi chưa có nút đi đặt từ giỏ.

**Blocked by:** [09. Giỏ tài khoản trên nhiều thiết bị](09-account-cart.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 25, 26 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 13 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đơn mới ở trạng thái Chờ thanh toán và đơn miễn phí được xác nhận ngay đều bỏ đúng dòng khớp lịch và số người của từng nhóm.
- [x] Các dòng khác, kể cả chuyến cùng ngày, vẫn giữ nguyên. Nếu khách đã sửa trên thiết bị khác thì không xóa dòng có cơ cấu nhóm tuổi khác, kể cả khi tổng số người bằng nhau.
- [x] Mở lại đơn chờ cũ, chỉ nhận cảnh báo đã có đơn xác nhận, thoát giữa chừng, giá đổi chưa xác nhận, hết chỗ hoặc tạo đơn thất bại đều giữ nguyên giỏ.
- [x] Tạo đơn khi không có dòng khớp vẫn theo quy trình đặt tour hiện có. Thao tác của một tài khoản không ảnh hưởng giỏ của tài khoản khác.
- [x] Kiểm thử bằng dữ liệu tách biệt qua BFF và Booking. Đọc lại giỏ sau từng kết quả tạo đơn, gồm trường hợp hai người lớn đổi thành một người lớn và một trẻ em trên cùng lịch. Không thu tiền thật.
