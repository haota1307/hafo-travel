# 14: Lịch sử hội thoại tài khoản

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Chủ tài khoản bắt đầu, liệt kê, mở lại, tiếp tục và xóa từng cuộc trò chuyện tư vấn. AI Agent lưu hội thoại và tin nhắn trong `conversations` và `messages` thuộc PostgreSQL riêng theo [ADR 0016](../../../adr/0016-ai-agent-storage.md). Thời hạn áp dụng theo từng cuộc.

**Blocked by:** [01. Chat vãng lai VI/EN](01-guest-chat.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 28, 29, 31, 32 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 14, 15, 16, 17 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đăng nhập sau khi chat vãng lai không nhập cuộc trò chuyện của tab vào tài khoản. Đăng xuất hoặc chuyển tài khoản không hiển thị lịch sử của người dùng trước.
- [x] Chủ tài khoản mở lại và tiếp tục được cuộc trò chuyện còn hạn. Bắt đầu cuộc mới tách khỏi cuộc cũ, không tự dùng lại ngày, số người, giá hoặc chỗ cũ.
- [x] Áp dụng 90 ngày từ lượt trao đổi cuối của từng cuộc. Tiếp tục một cuộc chỉ gia hạn cuộc đó. Khi hết hạn hoặc bị xóa, cuộc trò chuyện biến mất khỏi danh sách và không mở lại được bằng mã cũ.
- [x] BFF xác định chủ tài khoản từ phiên. Người khác không thể đọc, tiếp tục hoặc xóa hội thoại dù biết mã hoặc cung cấp danh tính khác trong tin nhắn.
- [x] Kiểm thử qua API trợ lý và client với hai tài khoản, hai hội thoại có thời điểm trao đổi khác nhau, trước và sau hạn 90 ngày. Đối chiếu danh sách lẫn yêu cầu mở trực tiếp.
