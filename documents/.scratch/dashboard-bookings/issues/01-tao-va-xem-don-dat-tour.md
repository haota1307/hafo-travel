# 01: Tạo và xem đơn đặt tour

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên tạo đơn thủ công cho một chuyến và mở lại đơn vừa lưu trên dashboard.

**Blocked by:** None (can start immediately)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Trang dùng quyền UI:dashboard/bookings. Administrator có đủ quyền. Có thể cấp booking.get_all để đọc và booking.create để tạo. BFF từ chối thao tác thiếu quyền.
- [x] Khi chưa có đơn, danh sách thật trống. Nút Thêm đơn đặt tour mở Sheet gồm liên hệ, chuyến đi, số chỗ còn lại, số khách, chi phí, hạn giữ chỗ và ghi chú nội bộ.
- [x] Chấp nhận họ tên kèm email hoặc điện thoại, kể cả khi khách chưa có tài khoản. Thiếu cả hai kênh liên hệ thì không lưu.
- [x] Chọn một chuyến đang mở còn đủ chỗ trước ngày đi. Cần ít nhất một người lớn. Mỗi khách kể cả em bé chiếm một chỗ. Giá 0 hợp lệ, thiếu giá nhóm có khách thì không lưu.
- [x] Tổng tiền cập nhật theo số khách từng nhóm. Lưu đơn giá và mốc tuổi của hành trình, mặc định 2 và 12 tuổi nếu chưa cấu hình. Đổi cấu hình sau đó không đổi đơn cũ.
- [x] Đơn Chờ thanh toán giữ chỗ ngay, mặc định 24 giờ hoặc hạn nhân viên chọn, tối đa 23:59 ngày liền trước chuyến theo giờ Việt Nam. Chỉ tính chỗ giữ còn hạn khi kiểm tra sức chứa.
- [x] Với 3 chỗ còn lại, hai yêu cầu đồng thời mỗi yêu cầu 2 chỗ chỉ thành công một lần. Gửi lại cùng thao tác bị mất phản hồi trả cùng mã, không nhân đôi đơn, chỗ hoặc lịch sử.
- [x] Mã duy nhất tăng từ DT-001 qua DT-999 đến DT-1000, không sửa hoặc tái sử dụng. Mở lại tab Tổng quan thấy đúng người đặt, chuyến, chi phí, trạng thái, hạn và ghi chú. Lịch sử ghi người tạo và thời gian.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
