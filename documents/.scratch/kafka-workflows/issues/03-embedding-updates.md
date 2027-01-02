# 03: Tối ưu cập nhật embedding

**What to build:** Gom các lần sửa cùng nguồn để khách nhận bản mới nhất và giảm số lần tạo embedding.

**Blocked by:** 01

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 5, 6 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Với đồng hồ kiểm thử, lưu 5 lần trong 30 giây chỉ xử lý bản cuối. Nguồn khác và bản dịch khác vẫn được cập nhật độc lập.
- [x] Chỉ gửi đoạn đã thay đổi tới nhà cung cấp embedding. Giao lại cùng phiên bản không tạo thêm lần xử lý.
- [x] Ẩn hoặc xóa được xử lý ngay cả khi đang gom hoặc đang tạo embedding. Kết quả hoàn tất muộn và sự kiện cũ không khôi phục nội dung đã gỡ.
- [x] Kiểm thử quy tắc chung bằng sự kiện tour và mẫu sự kiện trang nội dung, không yêu cầu Identity đang chạy.
