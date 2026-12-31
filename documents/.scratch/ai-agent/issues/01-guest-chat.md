# 01: Chat vãng lai VI/EN

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách vãng lai mở khung chat nổi trên website, mô tả chuyến đi mong muốn và nhận câu hỏi làm rõ từ trợ lý qua OpenAI Responses. Khách có thể tiếp tục trong tab hiện tại hoặc bắt đầu cuộc trò chuyện mới.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [ADR 0016](../../../adr/0016-ai-agent-storage.md), chuyển cấu hình và quy trình migration của AI Agent sang TypeORM với cơ sở dữ liệu PostgreSQL riêng `ai_agent`. Giữ nguyên cấu hình các dịch vụ khác. Ticket 04 phụ trách pgvector cho phần truy xuất tài liệu.

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 1, 2, 27, 33 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 1, 14, 18, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Khách chưa đăng nhập mở được chat trên website công khai bằng tiếng Việt và tiếng Anh. Nút chat ẩn tại trang tài khoản, bước đặt tour và thanh toán.
- [x] Khi gửi tin, khách thấy trạng thái chờ rồi nhận trọn câu trả lời theo ngôn ngữ đang dùng. Trợ lý hỏi phần còn thiếu và hướng khách sang Liên hệ nếu chưa có căn cứ trả lời.
- [x] Tải lại cùng tab vẫn tiếp tục được cuộc trò chuyện. Bắt đầu cuộc mới bỏ ngữ cảnh cũ. Đóng tab kết thúc phiên và máy chủ không lưu lịch sử vãng lai.
- [x] Khởi chạy AI Agent trên cơ sở dữ liệu PostgreSQL thử tách biệt mà không cần kết nối MongoDB từ dịch vụ này. Khách gửi và nhận tin qua BFF sau khi chạy migration.
- [x] Model và giới hạn token được cấu hình ở server. Che thông tin liên hệ trong tin hiện tại và ngữ cảnh trước khi gửi ra ngoài. Khi vượt giới hạn lượt chat hoặc token, dừng gọi thêm và thông báo cho khách.
- [x] Khi OpenAI không phản hồi, khách biết chưa có kết quả, có thể thử lại hoặc mở Liên hệ. Chat không tự gửi yêu cầu tư vấn.
- [x] Kiểm thử qua BFF với OpenAI mô phỏng và kiểm thử client cho hai ngôn ngữ, trạng thái chờ, lỗi, dữ liệu gửi ra ngoài và vòng đời của tab.
