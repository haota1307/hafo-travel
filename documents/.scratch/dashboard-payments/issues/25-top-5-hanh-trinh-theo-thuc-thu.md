# 25: Top 5 hành trình theo thực thu

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Quản lý xếp hạng hành trình theo tiền đã thu trong kỳ, thống nhất với thẻ và biểu đồ Tổng quan.

**Blocked by:** [24](./24-thuc-thu-theo-ky.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Xếp hạng tối đa năm hành trình theo tổng khoản thu hợp lệ gắn với đơn của từng hành trình. Dùng cùng kỳ, giờ Việt Nam và điều kiện tính tiền với thẻ thực thu.
- [x] Thử hơn năm hành trình với đơn thu nhiều đợt, ghép muộn và hủy phiếu. Thứ hạng và số tiền cập nhật đúng ở kỳ nhận tiền, không nhân đôi khoản thu.
- [x] Chỉ hiện khi đủ quyền xem hành trình và số liệu tài chính. Không trả số liệu trái quyền qua HTTP. Bỏ nhãn mẫu, ẩn tiền hoàn, xử lý riêng trạng thái trống và lỗi.
- [x] Đổi tiêu chí xếp hạng không làm thay đổi kết quả thống kê đơn hoặc tư vấn hiện có.
