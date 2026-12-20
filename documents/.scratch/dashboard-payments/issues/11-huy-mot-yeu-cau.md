# 11: Hủy một yêu cầu

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên có quyền Sửa ngừng một yêu cầu đang chờ khi khách đổi ý, giữ lại lịch sử và số tiền thực nhận.

**Blocked by:** [03](./03-thu-toan-bo-bang-qr.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Chỉ cho hủy yêu cầu đang chờ. Sau khi hủy, trạng thái là **Đã hủy**, khoản đó không còn chiếm hạn mức chờ và không làm thay đổi tiền đã thu.
- [x] Ghi người hủy, thời điểm và lý do trong lịch sử. Tiền báo về cho yêu cầu đã hủy được đưa vào đối soát.
- [x] Kiểm tra lại khi ghi. Nếu yêu cầu vừa thành công, đã hủy hoặc hết hạn thì không hủy lại. Quyền Xem và Tạo không đủ để hủy qua HTTP.
- [x] Không xóa bản ghi, không tự hủy đơn đặt tour hay nhả chỗ chỉ vì hủy yêu cầu.
