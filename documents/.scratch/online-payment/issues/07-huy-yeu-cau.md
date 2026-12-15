# 07: Hủy yêu cầu thanh toán

**What to build:** Dịch vụ nội bộ hủy yêu cầu đang chờ và giữ lịch sử để xử lý tiền về sau khi khách đổi lựa chọn. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 04, 06

**Status:** resolved

- [x] Hủy qua gRPC chuyển `PENDING` sang `CANCELLED` và phát `payment.event.cancelled.v1` qua Outbox. Không hủy yêu cầu thành công hoặc phát thêm sự kiện khi lặp thao tác hủy.
- [x] Tiền vào lúc 10 giờ, yêu cầu bị hủy lúc 10 giờ 01, thông báo đến lúc 10 giờ 02. Yêu cầu vẫn bị hủy, giao dịch cần đối soát và không có sự kiện thành công. Kiểm thử cả tiền chuyển sau khi hủy.
- [x] Gửi lại khóa tạo cũ trả về cùng yêu cầu đã hủy. Khi đổi tiền cọc từ 3 triệu thành 4 triệu, bên gọi tạo khoản mới với `collectionId` khác và tra cứu được lịch sử cả hai khoản.
