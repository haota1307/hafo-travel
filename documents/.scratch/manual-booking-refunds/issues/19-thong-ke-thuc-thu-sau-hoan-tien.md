# 19: Thống kê thực thu sau hoàn tiền

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Quản lý đối chiếu riêng tiền thu, tiền hoàn và thực thu theo ngày tiền thực sự vào hoặc ra, kể cả khi ghi nhận hoặc hủy phiếu ở kỳ sau.

**Blocked by:** [04](./04-ghi-nhan-hoan-tien-trong-qua-khu.md), [07](./07-huy-phieu-hoan-tien.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 43, 44, 45. Tiêu chí 13, 28 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Hiển thị tổng thu hợp lệ, tổng tiền trên các phiếu hoàn còn hiệu lực và thực thu bằng tổng thu trừ tổng hoàn. Giữ quyền xem thống kê tài chính hiện có. Hủy đơn mà chưa trả tiền không làm giảm thực thu.
- [x] Thu 10 triệu đồng tháng 11, hoàn 8 triệu đồng tháng 12, nhập phiếu tháng 1. Nếu không có giao dịch khác thì thực thu lần lượt là 10 triệu đồng, âm 8 triệu đồng và 0 đồng.
- [x] Hủy phiếu ghi sai trong tháng 1 đưa thực thu tháng 12 về 0 đồng. Không thay đổi tháng thu gốc và không phát sinh khoản thu mới trong tháng 1.
- [x] Thẻ chỉ số, biểu đồ, so sánh kỳ trước và Top 5 hành trình tính cùng khoản hoàn đúng một lần theo thời điểm thực trả ở Việt Nam. Đối chiếu cả trường hợp thứ hạng thay đổi và kỳ có thực thu âm.
- [x] Qua BFF, dùng thời điểm hai phía nửa đêm cuối tháng, nhiều hành trình, nhập muộn và hủy phiếu. Trên trình duyệt, chuyển kỳ và so sánh các chỉ số với kết quả tính trước.
