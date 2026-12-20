# 14: Theo dõi tiền về

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên theo dõi QR đang chờ và biết ngay khi tiền về mà không phải liên tục đồng bộ ngân hàng.

**Blocked by:** [04](./04-thanh-toan-tu-chi-tiet-don.md), [05](./05-nhan-chuyen-khoan-va-xac-nhan-cho.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Chi tiết QR đang chờ hiển thị đếm ngược và kiểm tra trạng thái mỗi 5 giây. Dừng khi đóng chi tiết hoặc khi yêu cầu thành công, hết hạn hay bị hủy.
- [x] Khi thành công, hiển thị thông báo và làm mới yêu cầu, danh sách, thông tin đơn liên quan. Mở lại chi tiết không đặt lại hạn QR.
- [x] Danh sách tự làm mới mỗi 30 giây khi đang xem, không chạy tra cứu lịch sử SePay.
- [x] Kiểm tra giao diện bằng thời gian có thể điều khiển, kể cả khi chuyển giữa hai danh sách, rời trang và mở lại chi tiết.
