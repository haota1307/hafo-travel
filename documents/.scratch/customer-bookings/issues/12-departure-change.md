# 12: Yêu cầu đổi chuyến

**What to build:** Khách đề nghị đổi lịch cùng tour và xem trước chênh lệch. Nhân viên duyệt theo giá khách đã đồng ý rồi hai bên thấy chuyến mới và công nợ thực tế.

**Blocked by:** [08. Thanh toán phần còn lại](08-pay-balance.md), [11. Yêu cầu hủy đơn](11-cancellation-request.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 24, 25, 26, 27, 28, 29, 30, 31 tính từ đầu danh sách.

- [x] Trước ngày đi chỉ đơn đã xác nhận được chọn lịch khác cùng tour đủ chỗ. Đơn chờ chưa thu được hướng dẫn hủy rồi đặt lại. Gửi yêu cầu giữ nguyên chuyến cũ và chưa giữ chỗ mới.
- [x] Dùng chung danh sách và bộ lọc yêu cầu. Khi khách gửi yêu cầu đổi chuyến, hủy QR đang chờ. Trong lúc chờ duyệt, khách không thể trả thêm, sửa thông tin người đặt hoặc hành khách hay gửi thêm yêu cầu. Rút hoặc bị từ chối thì khôi phục các thao tác còn hợp lệ.
- [x] Nhân viên cần quyền đổi chuyến và ghi lý do khi xử lý. Kiểm tra lại đơn, chỗ và giá. Nếu chênh lệch tăng từ 500.000 lên 800.000 đồng thì chặn duyệt, từ chối có lý do và hướng dẫn gửi lại. Hết chỗ hoặc thiếu quyền giữ nguyên chuyến cũ.
- [x] Duyệt thành công mới chuyển chỗ, giữ mã đơn và lịch sử. Đã trả 10 triệu đổi sang 9 triệu thì hiển thị thừa 1 triệu và hướng dẫn liên hệ, không tự hoàn. Đổi sang 11 triệu thì cho trả thêm 1 triệu.
- [x] Đổi từ 20/01 sang 15/01 hoặc ngược lại đều hết hạn khi sang ngày 15/01 theo giờ Việt Nam. Thử duyệt đồng thời với rút hoặc hết hạn, chỉ ghi một kết quả và không chuyển chỗ hai lần.
