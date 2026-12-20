# 08: Tra cứu yêu cầu

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên lọc và sắp xếp yêu cầu thanh toán để tìm khoản cần theo dõi hoặc sắp hết hạn.

**Blocked by:** [03](./03-thu-toan-bo-bang-qr.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Hiện Mã thanh toán / Mã đơn, Người đặt, Loại thanh toán, Phương thức, Số tiền, Ngày tạo, Trạng thái. Cho bật Hạn thanh toán, Ngày thanh toán và Người tạo.
- [x] Tìm theo mã thanh toán, mã đơn, tên, điện thoại hoặc email. Lọc loại thanh toán, phương thức, trạng thái, khoảng ngày tạo và khoảng ngày hết hạn bằng thanh công cụ chung.
- [x] Phân biệt **Chờ thanh toán**, **Thành công**, **Hết hạn**, **Đã hủy**. Mặc định ngày tạo mới nhất trước.
- [x] Qua HTTP, kết hợp bộ lọc và sắp xếp tăng giảm từng cột trước phân trang, trả đúng tổng dòng. Từ trang 2 đổi thứ tự số tiền thì về trang 1, so sánh theo giá trị VNĐ thay vì chuỗi hiển thị.
