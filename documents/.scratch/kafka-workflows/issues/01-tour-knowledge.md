# 01: Đồng bộ tour qua Kafka

**What to build:** Khi nhân viên công khai hoặc sửa tour, trợ lý lấy nội dung mới nhất từ Booking. Khi nhân viên gỡ tour, trợ lý ngừng giới thiệu nguồn đó.

**Blocked by:** None (can start immediately)

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 1, 4, 6 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Bản nháp không xuất hiện trong tư vấn. Công khai hoặc sửa tour cập nhật đúng nguồn và ngôn ngữ, giữ lựa chọn bật/tắt hiện có.
- [x] Booking ghi sự kiện cùng giao dịch, kèm định danh và phiên bản. Hủy giao dịch không tạo nguồn. Khi Kafka phục hồi, thay đổi đã lưu tự đến AI Agent.
- [x] Ẩn hoặc xóa tour loại nguồn khỏi truy xuất ngay khi nhận sự kiện. Trợ lý kiểm tra lại nguồn trước khi trích dẫn.
- [x] Kiểm thử qua API tư vấn xác nhận giá, lịch và số chỗ lấy trực tiếp từ Booking dù chỉ mục chưa cập nhật.
