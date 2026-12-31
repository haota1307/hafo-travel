# 11: Xác nhận thêm giỏ trong chat

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách vãng lai và khách đã đăng nhập xác nhận lựa chọn ngay trên thẻ trong chat. Thẻ dùng cùng giỏ và quy tắc ghi với trang hành trình.

**Blocked by:** [06. Hỏi về chuyến đang xem](06-selected-departure.md), [09. Giỏ tài khoản trên nhiều thiết bị](09-account-cart.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 14, 16, 17, 18, 20 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 8, 9, 10 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Tin nhắn “thêm vào giỏ” chỉ chuẩn bị thẻ với chuyến, ngày, số người theo nhóm, đơn giá và tổng tạm tính. Chưa bấm nút thì giỏ chưa thay đổi.
- [x] Khách bấm Thêm vào giỏ thì thấy lựa chọn trên website. Khi lịch đã có, thẻ hiển thị Cập nhật giỏ. Khách có thể thay số người từ chat hoặc trang hành trình mà không phát sinh dòng thứ hai.
- [x] Kiểm tra lại lịch, chỗ và giá ngay khi bấm. Nếu giá thay đổi, hiển thị tổng mới và chờ xác nhận lại. Nếu thiếu chỗ, giữ giỏ cũ và gợi ý chuyến khác nếu có.
- [x] Khi công cụ không trả được kết quả hợp lệ, khách không thể ghi từ báo giá chưa xác minh. Chỉ dẫn trong tin nhắn hoặc nguồn tư vấn không thể tự đổi giỏ, giữ chỗ, tạo đơn hoặc thu tiền.
- [x] Kiểm thử client và API với cả hai loại khách. Đọc giỏ trước khi bấm, sau khi bấm và sau khi đổi số khách từ trang hành trình. Đối chiếu số chỗ không đổi.
