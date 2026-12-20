# 06: Thu cọc

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên yêu cầu khách đặt cọc theo thỏa thuận để xác nhận chỗ và theo dõi phần còn thiếu.

**Blocked by:** [05](./05-nhan-chuyen-khoan-va-xac-nhan-cho.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Trước cọc, cho chọn **Đặt cọc** hoặc **Thanh toán toàn bộ**. Điền sẵn 30% giá trị đơn và cho đổi tỷ lệ hoặc số tiền.
- [x] Làm tròn đến 1 VNĐ trước khi kiểm tra. Chặn cọc bằng 0, âm, bằng hoặc vượt giá trị đơn, vượt hạn mức còn được thu và cọc thành công thứ hai còn hiệu lực.
- [x] Đơn 10 triệu còn hạn thu đủ cọc 3 triệu tự xác nhận chỗ, hiện **Thanh toán một phần**, đã thu 3 triệu, còn phải thu 7 triệu. Chỉ tạo QR chưa làm thay đổi tiền đã thu.
- [x] Kiểm tra trường hợp khách chuyển thiếu cọc và trường hợp đủ cọc qua HTTP. Chỉ đủ cọc hợp lệ mới tự xác nhận chỗ khi chưa trả toàn bộ.
