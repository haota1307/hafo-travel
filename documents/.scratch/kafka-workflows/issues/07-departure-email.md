# 07: Email điều hành chuyến

**What to build:** Nhân viên điều hành theo dõi việc gửi thông báo chuyến qua Kafka với đúng điều kiện của từng loại thư.

**Blocked by:** 05

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 12, 14 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Kiểm thử nhắc khởi hành, bổ sung hành khách, báo thay đổi, hủy chuyến và cảm ơn với đúng người nhận, thời hạn, điều kiện hoãn hoặc hủy hiện có.
- [x] Khi thay đổi điểm hẹn trong thời gian chờ, thư cũ bị bỏ qua và thông báo mới dùng đúng điểm hẹn. Phát lại không gửi lại bản cũ.
- [x] Màn hình điều hành phản ánh kết quả theo từng yêu cầu. Không áp giới hạn gửi của email tài khoản cho thư điều hành.
