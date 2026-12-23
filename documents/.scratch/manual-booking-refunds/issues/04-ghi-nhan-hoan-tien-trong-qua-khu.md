# 04: Ghi nhận hoàn tiền trong quá khứ

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên nhập muộn vẫn ghi đúng ngày giờ khách đã nhận tiền để đối chiếu với chứng từ thực tế.

**Blocked by:** [02](./02-ghi-nhan-hoan-tien-mat-cho-don-da-huy.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 11, 12. Tiêu chí 6, 7 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Biểu mẫu mặc định thời điểm hiện tại và cho chọn thời điểm quá khứ theo giờ Việt Nam. Chi tiết phiếu thể hiện riêng thời điểm thực trả và thời điểm ghi nhận.
- [x] Từ chối thời điểm tương lai hoặc tổng tiền hoàn tính đến thời điểm thực trả vượt các khoản thu hợp lệ đến lúc đó. Vẫn kiểm tra hạn mức hiện tại khi xác nhận.
- [x] Đơn thu 2 triệu đồng ngày 10, thêm 3 triệu đồng ngày 12 rồi hủy. Ngày 14 nhập hoàn 4 triệu đồng, ngày thực trả 11 và 15 bị từ chối, ngày 13 được chấp nhận.
- [x] Dùng đồng hồ kiểm soát được khi kiểm thử qua BFF. Đối chiếu hai phía nửa đêm Việt Nam và đọc lại số tiền, thời gian của phiếu hợp lệ. Lần nhập sai không thay đổi hạn mức.
