# 13: Trạng thái hoàn tiền trên danh sách đơn

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên nhìn ngay trong cột Thanh toán để biết khách đã đóng và đã nhận lại tiền ở mức nào, đồng thời lọc các đơn theo trạng thái hoàn.

**Blocked by:** [02](./02-ghi-nhan-hoan-tien-mat-cho-don-da-huy.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 28, 29, 36. Tiêu chí 12, 19, 23 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Giữ trạng thái thanh toán ở trên. Chỉ hiện thêm nhãn Đã hoàn một phần hoặc Đã hoàn toàn bộ ngay bên dưới khi có khoản hoàn còn hiệu lực. Không thêm cột riêng.
- [x] Đơn đã hủy từng thu đủ rồi trả lại toàn bộ hiển thị Đã thanh toán và Đã hoàn toàn bộ. Nếu chỉ thu cọc rồi trả lại toàn bộ, hiển thị Thanh toán một phần và Đã hoàn toàn bộ. Cả hai đều còn phải thu 0 đồng.
- [x] Lọc đúng Chưa hoàn tiền, Đã hoàn một phần và Đã hoàn toàn bộ trên toàn danh sách trước khi phân trang. Đơn chỉ có phiếu đã hủy thuộc Chưa hoàn tiền và không có nhãn phụ.
- [x] Kiểm tra qua BFF và trên danh sách với quyền Xem đơn và Xem yêu cầu thanh toán. Cho thấy trạng thái tổng hợp đúng quyền mà không trả kèm chi tiết phiếu hoặc chứng từ.
