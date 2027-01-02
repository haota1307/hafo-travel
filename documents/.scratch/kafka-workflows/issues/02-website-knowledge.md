# 02: Đồng bộ nội dung website

**What to build:** Khi biên tập viên thay đổi trang công khai, trợ lý dùng đúng nội dung website do Identity quản lý.

**Blocked by:** 01

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 4, 6 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Trang nháp không được lập chỉ mục. Công khai hoặc sửa trang phát sự kiện qua Outbox và AI Agent lấy phiên bản công khai mới nhất qua gRPC.
- [x] Nguồn mới theo chính sách hiện tại. Đồng bộ trang đã tắt không tự bật lại. Hai bản Việt và Anh không ghi đè nhau.
- [x] Ẩn hoặc xóa trang loại nội dung khỏi kết quả tư vấn. Kiểm thử API xác nhận cập nhật một trang không làm đổi nguồn tour có cùng định danh.
