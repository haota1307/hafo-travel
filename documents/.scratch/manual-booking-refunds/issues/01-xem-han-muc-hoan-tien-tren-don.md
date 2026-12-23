# 01: Xem hạn mức hoàn tiền trên đơn

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên mở phần Thanh toán của đơn để biết đang giữ bao nhiêu tiền, còn phải thu bao nhiêu và tối đa có thể hoàn thêm bao nhiêu.

**Blocked by:** None (can start immediately)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 3, 4, 24, 25, 27, 36. Tiêu chí 1, 2, 11, 12, 19 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Chi tiết đơn hiển thị giá trị đơn, **Đã thu**, **Đã hoàn**, **Còn giữ**, **Còn phải thu** và **Có thể hoàn thêm**. Còn giữ bằng tổng thu hợp lệ trừ tổng hoàn còn hiệu lực.
- [x] Chỉ tính khoản thu đã xác nhận và phiếu thu còn hiệu lực. Yêu cầu đang chờ, chuyển khoản chưa ghép và phiếu thu đã hủy không làm tăng hạn mức.
- [x] Đơn còn hiệu lực giá 8 triệu đồng, đã thu 10 triệu đồng và chưa hoàn có hạn mức 2 triệu đồng. Nếu thu đủ, thiếu hoặc chưa thu, hạn mức bằng 0.
- [x] Đơn đã hủy chỉ thu cọc 3 triệu đồng, chưa hoàn thì có thể hoàn 3 triệu đồng và còn phải thu 0 đồng. Hủy đơn không tự ghi nhận hoàn tiền.
- [x] Qua HTTP của BFF và trên chi tiết đơn, người có quyền Xem đơn đặt tour và Xem yêu cầu thanh toán thấy số tổng hợp dù chưa có quyền Xem phiếu hoàn. Thiếu một trong hai quyền thì không nhận các số liệu này.
