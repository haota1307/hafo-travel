# 08: Hết hạn và cấp lại QR

**What to build:** Khi hết thời hạn, khách nhận mã mới cho cùng khoản cần thu. Payment phân biệt thời điểm ngân hàng nhận tiền với thời điểm thông báo đến. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 04, 06

**Status:** resolved

- [x] Yêu cầu chưa thanh toán chuyển sang `EXPIRED` khi hết hạn và phát `payment.event.expired.v1` qua Outbox. Kiểm thử cả thời hạn 15 phút mặc định và thời hạn do bên gọi chỉ định.
- [x] Dùng khóa ban đầu vẫn trả về yêu cầu đã hết hạn. Dùng khóa mới với cùng `collectionId` và số tiền cấp `paymentId` và mã thanh toán mới. Chỉ một yêu cầu mới được chờ kể cả khi gọi đồng thời.
- [x] Quy đổi giờ của nhà cung cấp về UTC. Với hạn 10:15:00 UTC+7, thử riêng các giao dịch hợp lệ lúc 03:14:59 và 03:15:00 UTC đều được chấp nhận. Lúc 03:15:01 UTC cần đối soát.
- [x] Khoản tiền chuyển sau hạn theo mã cũ không được tự động ghép sang mã mới. Yêu cầu đã thành công không bị chuyển sang hết hạn.
