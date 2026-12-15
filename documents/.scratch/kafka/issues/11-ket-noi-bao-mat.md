# 11: Cấu hình kết nối bảo mật

**What to build:** Ứng dụng cấu hình TLS và xác thực Kafka theo môi trường mà không đổi mã nghiệp vụ. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 03

**Status:** resolved

- [x] Hỗ trợ TLS, SASL PLAIN qua TLS và SCRAM-SHA-256/512. Giữ khả năng kết nối local trên mạng giới hạn khi tắt xác thực.
- [x] Kiểm thử các cấu hình hợp lệ và từ chối cấu hình thiếu thông tin xác thực, cơ chế không hỗ trợ hoặc PLAIN thiếu TLS trước khi mở kết nối.
- [x] Khi xác thực thất bại, báo rõ loại lỗi và không retry vô hạn. Kiểm tra thông báo và log không chứa mật khẩu, token hoặc nội dung chứng thực.
- [x] Tài liệu có cấu hình mẫu không chứa bí mật thật. Không yêu cầu dựng thêm cụm bảo mật local.
