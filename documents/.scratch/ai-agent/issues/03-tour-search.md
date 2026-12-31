# 03: Tìm tour bằng hội thoại

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách mô tả nhu cầu trong chat để tìm hành trình bằng công cụ tìm kiếm công khai của Booking. Khách nhận được danh sách ngắn và mở được từng hành trình phù hợp.

**Blocked by:** [01. Chat vãng lai VI/EN](01-guest-chat.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 4, 5, 6, 8 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 3, 8, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Câu hỏi có điểm đến, thời gian hoặc thời lượng được đối chiếu với dữ liệu đã đăng của ngôn ngữ đang dùng. Khi khách bổ sung điều kiện, trợ lý tận dụng phần đã rõ trong cuộc trò chuyện.
- [x] Khi khách chỉ nêu một số tiền, trợ lý hỏi ngân sách cho một người hay cả đoàn trước khi kết luận. Giá “Từ” được trình bày đúng là giá người lớn.
- [x] Với hơn ba kết quả phù hợp, một lượt hiển thị tối đa ba lựa chọn. Mỗi lựa chọn dẫn đến trang hành trình đúng ngôn ngữ và nêu lịch phù hợp khi đã xác định được.
- [x] Trước khi gọi công cụ, kiểm tra tham số. Dữ liệu không hợp lệ, không có kết quả hoặc công cụ gián đoạn đều có phản hồi phù hợp để khách bổ sung thông tin, thử lại hoặc liên hệ.
- [x] Giới hạn số lần gọi công cụ. Yêu cầu của mô hình nằm ngoài quyền tra cứu không thể ghi giỏ, lưu sở thích, tạo đơn, giữ chỗ hoặc thu tiền.
- [x] Kiểm thử qua BFF với OpenAI mô phỏng yêu cầu tìm kiếm, yêu cầu không hợp lệ và trường hợp lặp công cụ. Đối chiếu số thẻ và đích liên kết trên client.
