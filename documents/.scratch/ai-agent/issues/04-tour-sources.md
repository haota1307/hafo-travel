# 04: Tư vấn từ nội dung hành trình

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách hỏi về lịch trình, dịch vụ bao gồm hoặc nội dung khác của hành trình và nhận câu trả lời kèm đường dẫn nguồn. AI Agent dùng RAG trên bản đã đăng theo ngôn ngữ đang xem.

**Blocked by:** [01. Chat vãng lai VI/EN](01-guest-chat.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 2, 7, 8 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 4, 5, 8 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Câu hỏi về hành trình có thể được trả lời trước khi khách chọn ngày hoặc số người. Khách mở được nguồn hiện hành cùng ngôn ngữ từ câu trả lời.
- [x] Theo [ADR 0016](../../../adr/0016-ai-agent-storage.md), chuẩn bị pgvector tương thích với PostgreSQL của dự án và bật extension `vector` trong `ai_agent`. Chạy lại migration trên môi trường thử vẫn tra cứu được các tài liệu đã lưu.
- [x] Tự đồng bộ hành trình đã đăng vào `knowledge_documents`, liên kết từng đoạn và vector trong `document_chunks` với tài liệu nguồn. Dùng OpenAI tạo embedding. Đồng bộ lại cùng nội dung không tạo lại embedding, sửa một phần chỉ tạo lại cho phần thay đổi.
- [x] Kết hợp tìm kiếm toàn văn và tìm kiếm vector theo ngôn ngữ, giới hạn theo hành trình đã chọn khi có. Với dữ liệu thử, cả câu hỏi chứa từ khóa chính xác và câu diễn đạt tương đương đều tìm được đúng đoạn. Dùng PostgreSQL có pgvector thật và mô phỏng OpenAI.
- [x] Mỗi lượt dùng tối đa bốn đoạn liên quan. Bản nháp, khối ẩn, nội dung đã đổi, xóa hoặc gỡ đăng không được trích dẫn, kể cả khi chỉ mục còn đoạn cũ.
- [x] Nếu nguồn không xác minh được, trợ lý nêu phần chưa rõ và hướng khách sang Liên hệ. Giá và chỗ ghi trong bài không được dùng để xác nhận tình trạng hiện tại.
- [x] Chỉ dẫn nằm trong nội dung tour không thể yêu cầu trợ lý ghi giỏ, tạo đơn, giữ chỗ hay thanh toán.
- [x] Kiểm thử qua BFF với nguồn thử VI/EN và OpenAI mô phỏng. So sánh nguồn hiển thị, các đoạn gửi đi và yêu cầu embedding trước và sau khi sửa bản nháp, đăng lại hoặc gỡ nội dung.
