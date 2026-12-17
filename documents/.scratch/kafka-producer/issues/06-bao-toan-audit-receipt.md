# 06: Bảo toàn Audit Receipt và phục hồi nhật ký

**What to build:** Người xem tra cứu được đúng một mục nhật ký với thời điểm gốc sau gián đoạn. Identity, Booking, Media và Payment chỉ xóa mục trong `audit_outbox` khi Audit xác nhận đã lưu đúng sự kiện. [Spec Kafka Producer](../../../specs/kafka-producer.md)

**Blocked by:** 02, 03

**Status:** resolved

- [x] Kiểm tra producer được chọn với luồng `system-audit-logs` tại commit `8208478` theo ADR 0008, giữ tách biệt với `main`. Dùng các ca giao nhận và hoàn tác hiện có của cả bốn nguồn trên MongoDB và PostgreSQL.
- [x] Khi ghi mục chờ thất bại, thay đổi nghiệp vụ hoàn tác. Khi Kafka tắt, thay đổi và mục chờ vẫn được lưu cùng giao dịch. Khi bật lại, nguồn gửi cả mục cũ của Identity qua Kafka, không chuyển sang ghi bằng gRPC.
- [x] Broker xác nhận `audit.event.submitted.v1` chưa làm mất mục chờ. Nguồn chỉ xóa đúng mục sau `stored` hợp lệ qua `audit.event.receipt.v1`. Xác nhận trùng, sai bên phát, nguồn, `eventId`, `causationId`, `processId`, key hoặc digest không xóa nhầm dữ liệu.
- [x] Dùng lại ca Identity để tách biệt mất xác nhận của broker, mất xác nhận sau khi Audit đã lưu và Audit dừng quá thời hạn lưu thông điệp. Sau phục hồi, nguồn gửi lại cùng `messageId` bằng `eventId`, key, nội dung và mã xử lý gốc. Truy vấn qua BFF và gRPC chỉ thấy một mục đúng thời điểm.
- [x] Khi thiếu xác nhận, tăng dần thời gian chờ đến 60 giây kèm độ lệch ngẫu nhiên. Sau 10 lần thất bại liên tiếp có cảnh báo và vẫn thử lại.
- [x] Với `invalid` hoặc `conflict` hợp lệ, nguồn dừng tự gửi mục bị từ chối, giữ bản lỗi và cảnh báo. Cùng ID khác nội dung không ghi đè bản gốc. Sự kiện hợp lệ kế tiếp vẫn được lưu.
