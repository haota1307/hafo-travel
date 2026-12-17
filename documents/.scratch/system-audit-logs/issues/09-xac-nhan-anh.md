# 09: Xác nhận ảnh

**What to build:** Người quản lý nội dung biết ai đã xác nhận ảnh sẵn sàng sử dụng và tra cứu được ảnh theo mã. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 01, 02

**Status:** resolved

- [x] Cấp chữ ký, tải chưa xong và xác nhận thất bại không tạo mục. Lần đầu Media chuyển ảnh từ chờ sang sẵn sàng tạo đúng một mục với người xác nhận.
- [x] Dùng nhà cung cấp giả lập để thử xác nhận lại cùng mã qua BFF, kể cả hai lần đồng thời. Dashboard VI/EN chỉ có một mục ảnh và không lộ chữ ký hay thông tin xác thực.
- [x] Thay đổi trạng thái và mục chờ trong Media được lưu cùng giao dịch. Khi không thể lưu mục chờ, trạng thái không chuyển sang sẵn sàng.
- [x] Khi Kafka tắt, xác nhận hợp lệ vẫn lưu được cùng mục chờ. Sau khi bật lại, tra cứu thấy đúng một mục và Media chỉ xóa mục chờ sau xác nhận của Audit.
