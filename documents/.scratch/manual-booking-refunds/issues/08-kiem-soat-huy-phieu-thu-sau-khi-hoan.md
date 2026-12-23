# 08: Kiểm soát hủy phiếu thu sau khi hoàn

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên thu tiền biết vì sao một phiếu thu tiền mặt chưa thể hủy khi đơn đã trả lại tiền cho khách.

**Blocked by:** [02](./02-ghi-nhan-hoan-tien-mat-cho-don-da-huy.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 22. Tiêu chí 14 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Đơn chỉ thu tiền mặt 10 triệu đồng và đã hoàn 8 triệu đồng. Hủy phiếu thu bị từ chối, giải thích tổng thu sau hủy sẽ thấp hơn tổng đã hoàn và giữ nguyên cả hai khoản.
- [x] Nếu số thu còn lại bằng hoặc lớn hơn tổng hoàn còn hiệu lực thì không chặn vì lý do này. Giữ các điều kiện hủy phiếu thu hiện có và tính lại công nợ sau khi hủy hợp lệ.
- [x] Qua hai phiên HTTP, cho một người hủy phiếu thu trong khi người kia ghi nhận hoàn tiền. Chỉ chấp nhận kết quả bảo đảm tổng hoàn không vượt tổng thu hợp lệ.
- [x] Đọc lại phiếu thu, lịch sử hoàn và chi tiết đơn sau mỗi trường hợp. Hủy phiếu thu không tạo phiếu hoàn hoặc thay đổi trạng thái và chỗ của đơn.
