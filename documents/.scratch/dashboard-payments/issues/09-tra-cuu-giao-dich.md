# 09: Tra cứu giao dịch

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên đối soát tìm từng lần nhận tiền và tra được cả chuyển khoản chưa gắn với yêu cầu.

**Blocked by:** [03](./03-thu-toan-bo-bang-qr.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Hiện Mã giao dịch, Mã thanh toán / Mã đơn, Người đặt, Phương thức, Số tiền thực nhận, Thời gian nhận và Trạng thái đối soát. Cho bật Ngân hàng, Mã tham chiếu ngân hàng và Người thu.
- [x] Tìm theo mã giao dịch, mã thanh toán, mã đơn, tên, điện thoại, email, nội dung chuyển khoản hoặc tham chiếu ngân hàng. Lọc phương thức, trạng thái đối soát và khoảng ngày giao dịch.
- [x] Hiện **Đã khớp**, **Cần đối soát**, **Đã đối soát** và số cần đối soát ở đầu trang khi có khoản cần xử lý. Xem chi tiết, nội dung chuyển khoản, nguyên nhân và lịch sử xử lý. Chỉ mở yêu cầu hoặc đơn có liên kết hợp lệ.
- [x] Mặc định mới nhất theo thời điểm nhận. Kiểm tra qua HTTP việc lọc, tổng dòng và sắp xếp hai chiều mọi cột trước phân trang. Đổi thứ tự từ trang 2 về trang 1, kể cả khi sắp số tiền.
- [x] Tìm được giao dịch thiếu mã bằng nội dung và số tiền thực nhận vẫn đúng khi khác số yêu cầu.
