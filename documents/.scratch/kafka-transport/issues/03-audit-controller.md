# 03: Đăng ký các bên nhận nhật ký trong NestJS

**What to build:** Đăng ký các controller nhận Submission và Receipt trong các module Audit, giữ nguyên callback typed và nghiệp vụ. [Spec](../../../specs/kafka-transport.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

**Type:** enhancement

- [x] Chuyển Audit, Identity, Media và module dùng chung cho Booking và Payment sang controller, giữ mỗi worker một instance.
- [x] Bổ sung kiểm thử qua giao diện giao nhận cho Receipt sai hoặc trùng và gửi tiếp sau cảnh báo. Đối chiếu kiểm tra mã, nguồn, key và digest. Tích hợp thay đổi vào các module Audit.

## Tích hợp và nghiệm thu

Sau khi [System Audit Logs](../../../specs/system-audit-logs.md) vào `main` qua PR #14 và #15, cả 10 file trong patch đã được tích hợp trực tiếp vào source trên nền `54e915b`. Không cần áp dụng patch riêng. BFF chỉ thay đổi kiểm thử.

[Audit](../../../../server/apps/audit/src/app/modules/audit/consumers/audit-submission.consumer.ts) nhận Submission và gửi Receipt. [Identity](../../../../server/apps/identity/src/app/modules/audit-outbox/consumers/audit-receipt.consumer.ts) và [Media](../../../../server/apps/media/src/app/modules/media/services/media-audit.worker.ts) nhận Receipt qua controller riêng. Booking và Payment dùng chung [PostgresAuditModule](../../../../server/libs/audit-delivery/src/lib/postgres.module.ts).

Đã kiểm tra bốn nguồn giữ mục chờ sau ACK, chỉ xóa sau Receipt stored hợp lệ, giữ bản lỗi invalid hoặc conflict và bỏ qua Receipt trùng hoặc sai. Với Identity, broker ghi 11 lần gửi khi thiếu Receipt, có cảnh báo sau lần thứ 10. Sau khi dữ liệu ở Kafka hết hạn, Audit phục hồi và truy vấn trả về một mục ở thời điểm gốc. [Kết quả tích hợp](04-tich-hop.md)
