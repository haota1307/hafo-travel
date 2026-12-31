# 15: Ghi nhớ sở thích có xác nhận

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Chủ tài khoản có thể cho phép trợ lý ghi nhớ từng sở thích du lịch và xóa riêng khi không còn phù hợp. AI Agent lưu sở thích đã xác nhận trong `user_memories` theo chủ tài khoản, độc lập với hội thoại, và chỉ dùng những sở thích liên quan trong cuộc trò chuyện mới.

**Blocked by:** [14. Lịch sử hội thoại tài khoản](14-account-conversations.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 30, 31, 32 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 16, 17 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Khi khách nói thích đi biển, trợ lý có thể đề xuất nội dung cụ thể để khách xem. Chỉ bấm xác nhận mới lưu. Trước khi xác nhận, sở thích chưa xuất hiện ở cuộc mới. Khách vãng lai không có bộ nhớ sở thích lâu dài.
- [x] Chủ tài khoản xem được các sở thích mình đã xác nhận. Cuộc mới chỉ dùng sở thích liên quan. Yêu cầu hiện tại được ưu tiên khi khác với sở thích cũ.
- [x] Ngày đi, số khách, giá và chỗ của cuộc trước không được dùng làm mặc định cho lần mới. Trợ lý không thể tự ghi thêm sở thích qua công cụ hay nội dung tài liệu.
- [x] Xóa hội thoại vẫn giữ sở thích đã lưu riêng. Xóa một sở thích làm ngừng dùng sở thích ấy ở cuộc mới và giữ nguyên các sở thích khác cùng lịch sử hội thoại.
- [x] Kiểm thử API và client với OpenAI mô phỏng, hai tài khoản và một phiên vãng lai. Đối chiếu thông tin được gửi trong cuộc mới trước xác nhận, sau xác nhận và sau khi xóa. Người khác không thể xem hoặc thay đổi sở thích của chủ tài khoản.
