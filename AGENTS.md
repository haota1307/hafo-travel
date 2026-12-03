# Bản đồ tài liệu cho Agent
Tùy theo phạm vi tác vụ, agent cần đọc các tài liệu tương ứng:

- **Thêm tính năng hoặc thay đổi hành vi nghiệp vụ:** Đọc [Quy trình spec và điều phối agent](documents/specs/README.md).
- **Thay đổi Frontend:** Đọc [Quy ước Frontend](documents/frontend.md). Khi tích hợp API, tham khảo thêm mục [Mẫu module gọi API](documents/frontend.md#mẫu-module-gọi-api).
- **Thay đổi Backend:** Đọc [Quy ước Backend](documents/backend.md).

**Nguyên tắc:**
- Chỉ đọc tài liệu liên quan đến phạm vi thay đổi, không cần đọc toàn bộ tài liệu dự án.
- Nếu tác vụ liên quan đến nhiều phạm vi (FE, BE, nghiệp vụ), phải đọc đầy đủ tài liệu tương ứng.
- Nếu phát hiện tài liệu có quy định liên quan trực tiếp đến tác vụ, phải ưu tiên tuân thủ trước khi triển khai.