# 04: Khôi phục đồng bộ kiến thức

**What to build:** Quản trị viên thấy nguồn gặp lỗi và có thể phục hồi tư vấn khi dịch vụ embedding hoạt động trở lại.

**Blocked by:** 02, 03

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 7, 8 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Lỗi embedding không làm mất thay đổi trên website. Trợ lý loại bản lỗi thời và vẫn tra cứu tour trực tiếp được.
- [x] Thử lại có giới hạn. Hết lượt thì đưa thông điệp vào DLQ và hiển thị lỗi ở kho kiến thức.
- [x] Kiểm thử giao diện và API đồng bộ lại. Người chỉ có quyền xem bị từ chối. Người có quyền xem và knowledge.update phục hồi được nguồn.
- [x] Đối chiếu Việt và Anh cho cả tour và trang sau 24 giờ mặc định, tôn trọng AI_AGENT_SYNC_SECONDS và khôi phục nguồn bị bỏ sót mà không tự bật nguồn đã tắt.
