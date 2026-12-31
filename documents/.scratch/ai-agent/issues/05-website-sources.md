# 05: Tư vấn từ trang nội dung website

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách hỏi về thông tin trên các Trang nội dung và mở đúng bản công khai từ câu trả lời. Mở rộng cơ chế truy xuất của hành trình sang nội dung website do Identity cung cấp.

**Blocked by:** [04. Tư vấn từ nội dung hành trình](04-tour-sources.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 2, 7, 8 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 4, 5, 8 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Cả trang có sẵn và trang tạo thêm đều dùng bản đã đăng theo ngôn ngữ đang xem. Sửa riêng bản nháp không làm thay đổi nội dung tư vấn.
- [x] Sau khi đăng địa chỉ mới, đường dẫn nguồn mở đúng trang hiện hành. Bản bị ẩn, xóa, gỡ đăng hoặc chưa đăng ở ngôn ngữ đang xem không còn được trích dẫn, kể cả khi đồng bộ chưa xong.
- [x] Dùng chung kho tài liệu PostgreSQL và cơ chế tìm kiếm kết hợp pgvector của ticket 04. Phân biệt nguồn trang và hành trình kể cả khi trùng định danh. Đổi riêng URL không tạo lại embedding. Khi cần cả hai nguồn, tổng số đoạn dùng trong lượt trả lời không vượt quá bốn.
- [x] Nếu không có nguồn hợp lệ, khách thấy hướng dẫn liên hệ. Nội dung trang không được mở rộng quyền công cụ hoặc thay thế số liệu chỗ và giá do Booking cung cấp.
- [x] Kiểm thử qua BFF với các bản VI/EN của cùng trang, dữ liệu cũ trong chỉ mục và OpenAI mô phỏng. Kiểm tra cả đường dẫn khách mở và nội dung thực sự dùng để trả lời.
