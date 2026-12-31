# 08: Giỏ vãng lai trên trang tour

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách chưa đăng nhập xác nhận thêm chuyến từ trang hành trình, xem danh sách đã chọn, sửa số khách hoặc xóa riêng một dòng. Giỏ trên trình duyệt tồn tại độc lập với phiên chat.

**Blocked by:** [02. Kiểm tra chỗ và giá trên trang tour](02-departure-quote.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 17, 18, 19, 20, 21, 34 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 9, 10, 11, 14, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Khách bấm Thêm vào giỏ mới ghi lựa chọn. Có thể lưu nhiều lịch, kể cả hai chuyến cùng ngày. Cùng lịch chỉ có một dòng và nút Cập nhật giỏ thay số khách từng nhóm sau khi xác nhận.
- [x] Mỗi lần thêm hoặc sửa phải kiểm tra lại lịch, chỗ và giá với Booking. Nếu giá đổi, hiển thị tổng mới và đợi khách xác nhận lại trước khi ghi.
- [x] Thiếu chỗ thì giữ giỏ cũ và gợi ý lịch khác nếu có. Khi chưa kiểm tra được, giữ giỏ cũ và cho thử lại. Thêm hoặc sửa giỏ không tạo đơn hay trừ chỗ.
- [x] Xóa hoặc sửa một dòng giữ nguyên các dòng khác. Đóng tab rồi mở lại website trên cùng trình duyệt vẫn thấy giỏ, kể cả khi dịch vụ AI gián đoạn.
- [x] Kiểm thử client và kết quả tra cứu qua BFF với hai lịch cùng ngày, thao tác lặp, giá đổi và chỗ giảm giữa lúc xem và lúc xác nhận.
