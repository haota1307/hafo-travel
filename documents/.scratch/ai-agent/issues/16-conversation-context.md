# 16: Duy trì ngữ cảnh khi chat dài

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách vãng lai và chủ tài khoản có thể tiếp tục cuộc trò chuyện dài trong hạn mức cấu hình. Trợ lý giữ thông tin cần cho câu hỏi hiện tại, giới hạn dữ liệu gửi ra ngoài và thông báo khi phải dừng. AI Agent ghi nhận mức dùng token vào `token_usage` trong PostgreSQL riêng, tách khỏi nội dung tin nhắn.

**Blocked by:** [14. Lịch sử hội thoại tài khoản](14-account-conversations.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 3, 27, 29, 31, 33 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 18, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Với lịch sử dài, yêu cầu gửi OpenAI sử dụng tóm tắt và tin gần nhất thay vì toàn bộ hội thoại. Giới hạn ngữ cảnh không làm mất lịch sử tài khoản còn hạn hoặc khiến máy chủ lưu hội thoại vãng lai.
- [x] Khi có lựa chọn đang xem, sở thích đã xác nhận hoặc đoạn nguồn, chỉ đưa phần liên quan vào hạn mức của lượt. Dữ liệu hiện tại được ưu tiên và không dùng giá hoặc chỗ trong tóm tắt để xác nhận tình trạng mới.
- [x] Che thông tin liên hệ trước khi gửi ra ngoài, kể cả khi thông tin nằm trong câu hỏi, tin cũ hay tóm tắt. Kiểm tra với cả hai loại khách.
- [x] Giới hạn lượt chat, số lần gọi công cụ và token theo cấu hình server. Khi chạm giới hạn hoặc công cụ không trả kết quả, dừng gọi thêm, nêu phần chưa xác minh được và hướng dẫn khách thử lại hoặc liên hệ.
- [x] Với OpenAI mô phỏng, đối chiếu số token ghi nhận với số thực dùng do nhà cung cấp trả về cho từng lần gọi trong lượt. Kiểm thử cả phản hồi đầy đủ và trường hợp dừng giữa lượt, đồng thời kiểm tra thông báo trên client.
