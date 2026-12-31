# Tách quyền tư vấn khỏi quyền thay đổi giỏ hàng

Giỏ hàng dùng chung cho trang hành trình và trợ lý, kể cả khi dịch vụ AI gián đoạn. Booking sở hữu giỏ tài khoản và kiểm tra lại chỗ, giá theo lịch khi khách xác nhận. AI Agent chỉ tra cứu và chuẩn bị thẻ lựa chọn để nội dung hội thoại hay tài liệu truy xuất không thể tự thay đổi giỏ hoặc giữ chỗ.

AI Agent sở hữu hội thoại tài khoản, sở thích khách đồng ý lưu và chỉ mục nội dung công khai theo [ADR 0016](0016-ai-agent-storage.md). Chỉ mục có thể chậm hơn bản đã đăng nên trợ lý kiểm tra lại nguồn trước khi trích dẫn và luôn lấy giá, chỗ từ Booking.
