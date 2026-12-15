# 09: Xử lý giao dịch đến muộn và đồng thời

**What to build:** Khi hai mã của một khoản cần thu cùng nhận tiền hoặc thông báo đến muộn, Payment chỉ xác nhận một lần và giữ đủ lịch sử. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 07, 08

**Status:** resolved

- [x] Với hạn 20 phút, tiền về phút 19 và thông báo đến phút 21 cho phép `EXPIRED` chuyển sang `SUCCEEDED` nếu khoản chưa thu. Phiên bản trạng thái tăng để bên nhận phân biệt kết quả mới khi đọc sự kiện đảo thứ tự.
- [x] Nếu mã mới đang chờ, xác nhận mã cũ đúng hạn và hủy yêu cầu mới trong cùng giao dịch với lý do khoản đã thanh toán. Bên nhận nhận `succeeded` và `cancelled` đúng từng yêu cầu. Tiền chuyển tiếp theo mã mới cần đối soát.
- [x] Nếu mã mới đã thanh toán, tiền đúng hạn theo mã cũ được phát hiện sau chỉ cần đối soát. Không đảo kết quả của yêu cầu đã hủy hoặc tự khôi phục đơn.
- [x] Gửi hai giao dịch hợp lệ đồng thời theo hai mã trong kiểm thử tích hợp. Cả hai khoản tiền vào được ghi nhận, chỉ một giao dịch thành công, giao dịch còn lại cần đối soát và không còn yêu cầu chờ.
