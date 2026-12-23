# 06: Kiểm soát ghi nhận trùng và đồng thời

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên có thể thử lại khi mất phản hồi và nhận hạn mức mới nếu đồng nghiệp vừa hoàn tiền trên cùng đơn.

**Blocked by:** [02](./02-ghi-nhan-hoan-tien-mat-cho-don-da-huy.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 13, 14. Tiêu chí 8, 9 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Bấm xác nhận hai lần hoặc gửi lại cùng thao tác sau khi mất phản hồi trả về cùng một phiếu và trừ hạn mức đúng một lần. Kiểm tra quyền khi trả lại kết quả.
- [x] Hai lần hoàn độc lập cùng số tiền vẫn tạo hai phiếu nếu đủ hạn mức và không vi phạm quy tắc trùng mã giao dịch.
- [x] Hai phiên nhân viên cùng hoàn 4 triệu đồng khi còn 5 triệu đồng. Chỉ một phiên thành công. Phiên kia thấy hạn mức mới 1 triệu đồng và không tạo thêm phiếu.
- [x] Kiểm thử qua HTTP của BFF với hai phiên, mất phản hồi và phát lại kết quả thanh toán. Sau khi đồng bộ, số phiếu, số còn giữ và hạn mức trên đơn đều khớp với các lần hoàn thực tế.
