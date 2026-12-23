# 18: Email thông báo hoàn tiền và đính chính

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Khách nhận thông báo mỗi lần được hoàn tiền và nhận thư đính chính nếu phiếu đã thông báo bị hủy. Nhân viên không phải lập lại phiếu khi gửi thư gặp lỗi.

**Blocked by:** [07](./07-huy-phieu-hoan-tien.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 39, 40, 41, 42. Tiêu chí 9, 26, 27 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Gửi một thư cho mỗi phiếu được ghi nhận thành công tới email tài khoản liên kết. Không dùng email liên hệ trên đơn để thay thế. Đơn chưa liên kết tài khoản không gửi thư.
- [x] Thư có mã đơn, tên tour, số tiền vừa hoàn, hình thức, thời điểm thực trả, tổng đã hoàn và liên kết mở đúng chi tiết đơn. Không kèm dữ liệu nội bộ hoặc chứng từ.
- [x] Hủy khi thông báo còn chờ thì bỏ qua cả hai thư. Nếu thông báo đã gửi thành công, hủy phiếu gửi đúng một thư đính chính. Bổ sung chứng từ không tạo thông báo hoàn mới.
- [x] Khi dịch vụ gửi thư tạm lỗi, phiếu vẫn có hiệu lực. Thử lại, gửi lại cùng yêu cầu lập phiếu hoặc nhận lại sự kiện không làm khách nhận trùng thông báo hay thư đính chính.
- [x] Dùng luồng HTTP của BFF và đầu ra email thử để kiểm tra người nhận, nội dung, số thư và thứ tự hủy. Mở liên kết từ thư thử trên trình duyệt bằng tài khoản sở hữu đơn. Không gửi tới khách thật.
