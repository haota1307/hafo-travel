# AI Agent dùng PostgreSQL và pgvector

AI Agent dùng cơ sở dữ liệu PostgreSQL riêng `ai_agent` cho hội thoại tài khoản, sở thích, tài liệu, embedding và số liệu sử dụng token. [pgvector](https://github.com/pgvector/pgvector#hybrid-search) cho phép kết hợp tìm kiếm theo vector với tìm kiếm toàn văn của PostgreSQL. Việc lưu tài liệu và các đoạn trích cùng nơi giúp quản lý phiên bản nguồn và tái sử dụng quy trình migration TypeORM của dự án.

## Phương án đã cân nhắc

Khung AI Agent ban đầu có cấu hình MongoDB. Dùng MongoDB Vector Search trên hạ tầng tự quản lý cần vận hành thêm [tiến trình mongot](https://www.mongodb.com/docs/search/self-managed/current/). Tách riêng vector sang PostgreSQL nhưng giữ hội thoại ở MongoDB cũng khiến một dịch vụ phải quản lý hai kho dữ liệu. Nhóm chọn một cơ sở dữ liệu cho cả hai nhu cầu.

## Hệ quả

Máy chủ PostgreSQL cần có pgvector tương thích trước khi bật extension `vector` trong `ai_agent`. Dù dùng chung máy chủ, AI Agent chỉ quản lý dữ liệu của mình. Trợ lý đọc nội dung công khai, chỗ và giá qua API của dịch vụ sở hữu theo [ADR 0015](0015-tour-assistant.md). Giỏ tài khoản và đơn đặt tour vẫn thuộc Booking.
