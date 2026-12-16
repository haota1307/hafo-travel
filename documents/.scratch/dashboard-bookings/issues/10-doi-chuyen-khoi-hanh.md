# 10: Đổi chuyến khởi hành

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên so sánh giá và chuyển toàn bộ đoàn sang chuyến khác cùng hành trình.

**Blocked by:** [07](./07-thoi-han-giu-cho.md), [09](./09-thay-doi-so-luong-hanh-khach.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Yêu cầu booking.change_departure. Chỉ chuyển đơn còn hiệu lực đến hết ngày đi sang chuyến mở đủ chỗ. Cho phép chuyển ra khỏi chuyến đóng. Khác hành trình phải hủy và tạo đơn mới.
- [x] Trước khi lưu hiển thị chênh lệch theo giá chuyến mới, giữ nguyên giảm giá và phụ thu, kiểm tra lại tuổi vào ngày mới theo mốc đã lưu. Chặn tổng âm, thiếu giá hoặc thiếu lý do khi giá trị đơn đã xác nhận thay đổi.
- [x] Giữ hạn cũ của đơn chờ hoặc rút ngắn đến 23:59 ngày trước chuyến mới nếu sớm hơn. Đơn chờ phải được xác nhận trước khi chuyển sang chuyến hôm nay.
- [x] Giữ mã đơn, lưu chuyến cũ và mới trong lịch sử. Qua BFF, nếu chuyến mới vừa hết chỗ thì toàn bộ đơn và số chỗ hai chuyến vẫn nguyên vẹn. Chỉ trả chỗ cũ khi đổi thành công.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
