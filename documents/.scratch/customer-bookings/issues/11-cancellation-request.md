# 11: Yêu cầu hủy đơn

**What to build:** Khách đề nghị hủy đơn đã thu tiền hoặc đã xác nhận. Nhân viên có quyền tiếp nhận và trả kết quả trong Đơn đặt tour.

**Blocked by:** [05. Cập nhật thông tin khách](05-edit-travellers.md), [07. Tiếp tục thanh toán](07-resume-payment.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 17, 23, 24, 26, 27, 29, 30, 35 tính từ đầu danh sách.

- [x] Trước ngày đi, đơn đã thu tiền hoặc đã xác nhận kể cả miễn phí và xác nhận chưa thu cho gửi yêu cầu. Gửi không tự hủy đơn, trả chỗ hay hoàn tiền. Khách xem được trạng thái.
- [x] Mỗi đơn chỉ có một yêu cầu chờ. Vô hiệu hóa QR chờ và chặn trả thêm, sửa liên hệ, sửa hành khách hoặc gửi tiếp trên cả giao diện và API. Khách vẫn xem và rút được yêu cầu của mình.
- [x] Dashboard hiển thị số lượng, bộ lọc và mục Yêu cầu của khách. Kiểm tra quyền xem và hủy. Khi xử lý cần lý do và kiểm tra lại tình trạng đơn. Duyệt hủy trả chỗ, giữ lịch sử thu và hướng dẫn hoàn tiền thủ công.
- [x] Rút hoặc từ chối giữ nguyên đơn. Cho sửa lại nếu còn hạn, tạo QR nếu còn nợ và gửi yêu cầu mới nếu đủ điều kiện. Khi đến ngày đi theo giờ Việt Nam, yêu cầu chờ hết hạn, đơn giữ nguyên và khách liên hệ hỗ trợ.
- [x] Thử rút cùng lúc duyệt. Hai bên cùng thấy một kết quả, chỉ hủy và trả chỗ nếu duyệt thắng. Tài khoản khác không thể xem hay rút yêu cầu.
