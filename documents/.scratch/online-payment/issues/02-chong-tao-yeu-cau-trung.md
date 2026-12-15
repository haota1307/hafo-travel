# 02: Chống tạo yêu cầu trùng

**What to build:** Bên gọi có thể thử lại khi mất phản hồi hoặc mở lại yêu cầu đang chờ mà không cấp thêm mã hay gia hạn ngoài ý muốn. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 01

**Status:** resolved

- [x] Gửi lại cùng `idempotencyKey` và dữ liệu sau khi mất phản hồi trả về cùng yêu cầu, mã và thời hạn. Dùng lại khóa với dữ liệu khác bị từ chối.
- [x] Khi dùng khóa mới cho cùng `collectionId` và dữ liệu tương ứng trong thời hạn, trả lại yêu cầu đang chờ. Đổi số tiền từ 3 triệu thành 4 triệu với cùng `collectionId` bị từ chối dù khóa mới.
- [x] Hai lần tạo đồng thời cho cùng khoản cần thu chỉ cho ra một yêu cầu đang chờ. Kiểm thử cả trường hợp trùng khóa và khác khóa.
- [x] Theo ADR 0004, khi giao dịch PostgreSQL bị hoàn tác, lần thử lại qua gRPC vẫn tạo được yêu cầu và không nhận kết quả của lần ghi thất bại.
