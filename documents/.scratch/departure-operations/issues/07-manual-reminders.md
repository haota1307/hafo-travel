# 07: Gửi email nhắc thủ công

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên xem trước thư nhắc khởi hành, chọn đơn nhận, gửi thư và theo dõi kết quả của từng đơn.

**Blocked by:** [04](./04-passenger-manifest.md), [06](./06-meeting-details.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 16, 17, 19, 35, 36 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 13, 14, 15, 26, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ cho phép gửi khi đủ ngày giờ, tên địa điểm và địa chỉ, đúng quyền Gửi thông báo. Chọn cả đoàn hoặc một số đơn đã xác nhận, xem trước thông tin chuyến, người đặt, điểm hẹn và thêm lời nhắn.
- [x] Hiển thị số đơn gửi được, số thiếu email và cảnh báo đã gửi cùng nội dung. Ưu tiên email liên hệ rồi email tài khoản. Thiếu cả hai thì hướng dẫn gọi điện, tiếp tục gửi các đơn hợp lệ.
- [x] Qua đầu ra thử nghiệm của Notification, hai đơn trùng email nhận hai thư riêng. Đơn thủ công chưa liên kết tài khoản vẫn nhận được thư. Không thay đổi người nhận email giao dịch hoặc quyền xem đơn.
- [x] Kiểm tra lại đơn, chuyến, địa chỉ và nội dung trước khi gửi. Thử lại do mất phản hồi không nhân đôi thư. Chủ động gửi lại thư lỗi không gửi lại cho các đơn thành công.
- [x] Lịch sử thông báo hiển thị mã đơn, loại thư, địa chỉ nhận, tác nhân, thời gian và kết quả chờ gửi, đã gửi, thất bại hoặc hủy do nội dung cũ. Chỉ ghi đã gửi khi nhà cung cấp tiếp nhận. Đối chiếu lịch sử chuyến và Nhật ký hệ thống.
