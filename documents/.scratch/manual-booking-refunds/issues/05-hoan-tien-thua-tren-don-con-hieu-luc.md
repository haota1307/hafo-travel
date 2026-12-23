# 05: Hoàn tiền thừa trên đơn còn hiệu lực

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên trả phần chênh lệch sau khi đổi chuyến hoặc điều chỉnh giá và tiếp tục thu đúng số còn thiếu nếu giá thay đổi lần nữa.

**Blocked by:** [02](./02-ghi-nhan-hoan-tien-mat-cho-don-da-huy.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 4, 24, 26, 28. Tiêu chí 1, 2, 11 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Đơn đã thu 10 triệu đồng giảm xuống 8 triệu đồng chỉ cho phép hoàn tối đa 2 triệu đồng. Nếu hoàn 1 triệu đồng vẫn báo thừa 1 triệu đồng. Từ chối trả quá phần thừa hoặc khi đơn chưa thu, thu thiếu hay vừa đủ.
- [x] Khi hoàn đủ 2 triệu đồng, đơn hiển thị đã thu 10 triệu đồng, đã hoàn 2 triệu đồng, còn giữ 8 triệu đồng, còn phải thu và có thể hoàn thêm đều bằng 0. Hai trạng thái là Đã thanh toán và Đã hoàn một phần.
- [x] Nếu giá tiếp tục tăng lên 9 triệu đồng sau lần hoàn trên, số tiền còn phải thu là 1 triệu đồng. Dùng số còn giữ khi tạo yêu cầu thanh toán hoặc ghi nhận thu tiếp.
- [x] Trên trình duyệt và qua HTTP, đổi giá khi biểu mẫu còn mở rồi xác nhận. Kiểm tra lại hạn mức theo giá mới. Lịch sử thu, trạng thái đơn và chỗ đã xác nhận vẫn giữ nguyên sau khi hoàn.
