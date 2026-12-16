# 13: Tạo đơn từ Yêu cầu tư vấn

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên tạo nhiều đơn từ cùng một yêu cầu và tra cứu theo cả hai chiều.

**Blocked by:** [01](./01-tao-va-xem-don-dat-tour.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Từ chi tiết tư vấn, mở form tạo đơn điền sẵn liên hệ, hành trình và chuyến nếu có. Áp dụng quyền đọc dữ liệu liên quan và booking.create.
- [x] Lưu thành công chuyển yêu cầu sang Đã tư vấn. BFF từ chối khi thiếu quyền hoặc hết chỗ mà không thay đổi trạng thái tư vấn.
- [x] Tạo hai đơn từ một yêu cầu thấy cả hai mã trong chi tiết tư vấn. Mỗi đơn liên kết về yêu cầu gốc theo quyền. Đơn đã hủy vẫn giữ liên kết và trạng thái tư vấn không đổi.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
