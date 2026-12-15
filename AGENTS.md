# Bản đồ tài liệu cho Agent

Tùy theo phạm vi tác vụ, agent cần đọc các tài liệu tương ứng:

- **Thêm tính năng hoặc thay đổi hành vi nghiệp vụ:** Đọc [Quy trình spec và điều phối agent](documents/specs/README.md).
- **Thay đổi Frontend:** Đọc [Quy ước Frontend](documents/frontend.md). Khi tích hợp API, tham khảo thêm mục [Mẫu module gọi API](documents/frontend.md#mẫu-module-gọi-api).
- **Thay đổi Backend:** Đọc [Quy ước Backend](documents/backend.md).
- **Tạo nhánh, commit, merge hoặc push:** Đọc [Quy trình Git](documents/agents/git.md). Bàn giao thay đổi chưa stage trên `feat/<tính-năng>` để người dùng review. Chỉ commit, push hoặc merge vào `dev` hay `main` khi người dùng yêu cầu rõ từng thao tác. Không commit trực tiếp vào `dev` hoặc `main`.

**Nguyên tắc:**

- Chỉ đọc tài liệu liên quan đến phạm vi thay đổi, không cần đọc toàn bộ tài liệu dự án.
- Nếu tác vụ liên quan đến nhiều phạm vi (FE, BE, nghiệp vụ), phải đọc đầy đủ tài liệu tương ứng.
- Nếu phát hiện tài liệu có quy định liên quan trực tiếp đến tác vụ, phải ưu tiên tuân thủ trước khi triển khai.

## Agent skills

Dùng các skill đã cài trong `.agents/skills/` theo [quy trình spec của dự án](documents/specs/README.md). Quy trình này quy định mẫu spec, thời điểm chia ticket và quyền dùng subagent.

### Issue tracker

Spec và ticket được lưu bằng Markdown. Xem [quy ước lưu spec và ticket](documents/agents/issue-tracker.md) để biết đường dẫn, cách tìm ticket và cách đánh dấu hoàn thành.

### Triage labels

Dùng [bảng nhãn triage](documents/agents/triage-labels.md) khi phân loại ticket.

### Domain docs

Xem [tài liệu nghiệp vụ và kiến trúc](documents/agents/domain.md) để tìm thuật ngữ và các quyết định liên quan.
