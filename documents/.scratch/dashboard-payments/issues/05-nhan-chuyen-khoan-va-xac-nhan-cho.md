# 05: Nhận chuyển khoản và xác nhận chỗ

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên thấy yêu cầu thành công, đơn đã trả đủ và chỗ được xác nhận ngay khi hệ thống ghi nhận chuyển khoản hợp lệ.

**Blocked by:** [03](./03-thu-toan-bo-bang-qr.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Với đơn còn hạn, nhận đúng mã, tài khoản, số tiền và đúng hạn thì yêu cầu thành công, giao dịch đã khớp, số còn phải thu bằng 0 và đơn tự xác nhận.
- [x] Xác nhận thủ công không tự ghi tiền. Thu đủ cho đơn đã xác nhận không trừ thêm chỗ. Lịch sử phân biệt xác nhận tự động và thao tác nhân viên.
- [x] Cùng giao dịch qua webhook và đồng bộ hoặc cùng sự kiện được gửi lại chỉ làm tăng số đã thu một lần. Hai lần chuyển thật cùng khoản giữ cả hai giao dịch, đưa khoản dư vào đối soát.
- [x] Không cộng dồn các lần chuyển sai số tiền. Giao dịch thiếu mã, chuyển thiếu, thừa hoặc trễ được giữ để kiểm tra, không tự xác nhận đơn.
- [x] Dùng SePay mô phỏng qua HTTP, kiểm tra đơn, giao dịch và chỗ sau khi xử lý Kafka, cả khi có sự kiện trùng hoặc đến sai thứ tự.
