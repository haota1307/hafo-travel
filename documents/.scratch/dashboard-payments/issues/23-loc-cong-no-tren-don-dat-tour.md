# 23: Lọc công nợ trên Đơn đặt tour

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên tìm các đơn còn nợ theo trạng thái thanh toán độc lập với trạng thái đặt tour.

**Blocked by:** [02](./02-don-mien-phi.md), [06](./06-thu-coc.md), [21](./21-dieu-chinh-gia-tri-don.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Thêm cột và bộ lọc **Thanh toán** theo bảng chung. Phân biệt **Chưa thanh toán**, **Thanh toán một phần**, **Đã thanh toán**, **Thanh toán thừa** và **Không cần thanh toán**.
- [x] Đơn 10 triệu đã cọc 3 triệu hiện thanh toán một phần dù chỗ đã xác nhận. Thu tiếp 2 triệu và 5 triệu thì tìm thấy trong nhóm đã thanh toán. Đơn miễn phí chưa thu thuộc nhóm không cần thanh toán.
- [x] Thông tin đã thu và còn phải thu khớp chi tiết đơn. Giao dịch chưa ghép và yêu cầu chờ không làm giảm số còn nợ. Sau điều chỉnh giá trị, nhóm lọc phản ánh số tiền mới.
- [x] Đối chiếu qua HTTP khi kết hợp bộ lọc trạng thái đơn với trạng thái thanh toán trên nhiều trang và kiểm tra hiển thị theo quyền.
