# Kiến trúc hệ thống

Trình duyệt vào ứng dụng Next.js. Next chuyển các yêu cầu API của ứng dụng tới BFF qua HTTP. BFF kiểm tra quyền ở các endpoint được bảo vệ và gọi service sở hữu nghiệp vụ qua gRPC.

```mermaid
flowchart LR
    Web[Trình duyệt] --> Next[Next.js]
    Next -->|HTTP| BFF
    BFF -->|Hồ sơ, vai trò, cài đặt| Identity
    BFF -->|Tiếp nhận và quản lý yêu cầu tư vấn| Booking
    BFF -->|Tra nhật ký| Audit
    BFF -->|Cấp và xác nhận upload| Media
    Identity -->|Gửi sự kiện quản trị từ outbox| Audit
    Identity -->|Tra ảnh khi lưu cài đặt| Media
    Identity -->|Gửi email tài khoản| Notification
    Notification --> Resend
    Web -->|Gửi file theo chữ ký| Cloudinary
    Media -->|Đối chiếu ảnh| Cloudinary
```

| Công việc                                 | Nơi bắt đầu                                                                 |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| Route, UI, i18n, form hoặc gọi API        | [Frontend](frontend.md)                                                     |
| Endpoint, service, contract hoặc dữ liệu  | [Backend](backend.md)                                                       |
| Phiên đăng nhập, quyền trang và quyền API | [Xác thực và RBAC](flows/auth-rbac.md)                                      |
| Tải ảnh và gắn ảnh vào nghiệp vụ          | [Upload media](flows/media-upload.md)                                       |
| Giao diện, nội dung và ảnh của cụm public | [Tài liệu public site](../client/documents/public-site/README.md)           |
| Cấu hình, chạy và kiểm tra local          | [README client](../client/README.md) · [README server](../server/README.md) |

Booking lưu yêu cầu từ trang Liên hệ và dashboard trong PostgreSQL. Xem [luồng đặt tour của khách hàng](specs/customer-bookings.md) và [thanh toán trực tuyến](specs/online-payment.md) để tra cứu quy tắc tạo đơn, giữ chỗ và thanh toán.

## AI Agent và giỏ hàng

Đây là kiến trúc của [trợ lý tư vấn tour và giỏ hàng](specs/ai-agent.md). Theo [ADR 0015](adr/0015-tour-assistant.md), AI Agent chuẩn bị lựa chọn cho khách. Khi khách xác nhận, website gọi Booking qua BFF để kiểm tra lại. Giỏ hàng và luồng đặt tour vẫn dùng được khi AI gián đoạn.

[![Sơ đồ AI Agent, các dịch vụ tra cứu, bộ nhớ và đường xác nhận giỏ hàng qua Booking](ai-agent-architecture.svg)](ai-agent-architecture.svg)

[Mở sơ đồ kích thước đầy đủ](ai-agent-architecture.svg) · [Chỉnh sửa bằng Excalidraw](ai-agent-architecture.excalidraw)

### Một lượt tư vấn

1. Next.js gửi câu hỏi, ngôn ngữ và lựa chọn đang xem đến BFF. BFF kiểm tra đầu vào, giới hạn tần suất qua Redis và xác định chủ tài khoản từ phiên đăng nhập nếu có.
2. AI Agent ghép tóm tắt, tin gần nhất, sở thích liên quan và lựa chọn hiện tại trong giới hạn token. Dữ liệu gửi tới OpenAI được che thông tin liên hệ.
3. OpenAI Responses có thể đề xuất gọi công cụ. AI Agent kiểm tra tên công cụ và tham số rồi gọi dịch vụ sở hữu dữ liệu qua gRPC. Ví dụ, với hai người lớn và một em bé miễn phí, Booking vẫn phải kiểm tra đủ ba chỗ trên đúng chuyến.
4. AI Agent gửi kết quả đã xác minh cho mô hình để diễn đạt câu trả lời theo ngữ cảnh, kể cả khi khách chỉ hỏi giá và số chỗ. Theo [ADR 0017](adr/0017-group-tour-comparison.md), Booking lọc và xếp hạng các chuyến theo ngân sách cả đoàn trong một lần tra cứu. Website nhận câu trả lời, nguồn và tối đa ba lựa chọn. Thẻ lấy số chỗ, đơn giá và tổng tạm tính từ Booking. AI Agent giới hạn số lần gọi công cụ và ghi nhận token thực dùng.

### Nguồn tư vấn và bộ nhớ

Theo [ADR 0016](adr/0016-ai-agent-storage.md), AI Agent dùng **PostgreSQL + pgvector** trong cơ sở dữ liệu riêng `ai_agent`. Xem [cấu hình và migration](../server/README.md#trợ-lý-du-lịch).

Trang [Kho tri thức](../server/README.md#kho-tri-thức) trong Dashboard cho phép quản trị viên bật tài liệu dành cho tư vấn, kiểm tra nguồn đồng bộ và thử tìm đoạn theo câu hỏi. Tài liệu nhập tay không có đường dẫn công khai.

- Để **tư vấn có dẫn nguồn (RAG)**, AI Agent đồng bộ bản đã đăng từ Booking và Identity theo ngôn ngữ. OpenAI Embeddings tạo vector cho các đoạn mới hoặc thay đổi. Khi khách hỏi, AI Agent kết hợp tìm kiếm toàn văn với so khớp vector của câu hỏi, kiểm tra lại nguồn rồi dùng tối đa bốn đoạn. Redis dùng chung lưu embedding truy vấn tối đa 24 giờ và kết quả truy xuất tối đa 5 phút. Mỗi lượt vẫn đối chiếu nội dung với nguồn đang được phép tư vấn. Giá và chỗ luôn được tra lại từ Booking.
- **Hội thoại vãng lai** chỉ tồn tại trong tab hiện tại và không tự chuyển vào tài khoản khi đăng nhập. AI Agent lưu hội thoại tài khoản trong 90 ngày từ lượt trao đổi cuối. Khách chủ động xác nhận lưu sở thích và có thể xóa từng sở thích độc lập với hội thoại.
- **Giỏ vãng lai** vẫn còn trên trình duyệt sau khi đóng tab. Khi đăng nhập, Booking gộp các chuyến vào giỏ tài khoản trong PostgreSQL. Nếu trùng lịch, hệ thống giữ số khách từng nhóm của tài khoản và thông báo để khách kiểm tra lại.

### Khi khách xác nhận

Khách bấm **Thêm vào giỏ** hoặc **Cập nhật giỏ** từ thẻ chat hay trang hành trình. BFF gọi thẳng Booking để kiểm tra lại lịch, giá và chỗ. Giá đổi thì khách xem và xác nhận lại. Thiếu chỗ thì giỏ giữ nguyên. Chỉ khi tạo đơn mới thành công, Booking mới giữ chỗ, chốt giá và bỏ dòng giỏ khớp lịch cùng số người của từng nhóm.

Sơ đồ dùng cổng BFF `3400` để khớp [sơ đồ tổng thể](system-architecture.svg). Cấu hình mẫu dùng `3300`. Khi chạy local, cổng trong `API_URL` của Next.js cần khớp với `PORT` của BFF.
