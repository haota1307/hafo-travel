# 05: Cập nhật thông tin khách

**What to build:** Khách sửa liên hệ và hoàn thiện danh sách hành khách trên đơn của mình trước hạn.

**Blocked by:** [04. Chi tiết đơn đặt tour](04-booking-detail.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 17, 20 tính từ đầu danh sách.

- [x] Đến 23:59 ngày trước ngày đi theo giờ Việt Nam, đơn còn hiệu lực cho sửa họ tên, email, điện thoại người đặt. Lưu lịch sử, không đổi hồ sơ hay liên kết tài khoản.
- [x] Nút Tôi cũng tham gia chuyến đi sao chép liên hệ. Nhập 3 trong 10 người rồi tải lại vẫn thấy 3/10. Bắt buộc tên và nhóm tuổi, cho bỏ trống ngày sinh, giới tính, điện thoại, ghi chú.
- [x] Giữ số lượng từng nhóm, kiểm tra ngày sinh nếu có theo tuổi tại ngày khởi hành. Không yêu cầu CCCD hay hộ chiếu.
- [x] Thử sửa qua giao diện và HTTP với tài khoản khác, đơn đã hủy, sai số lượng và từ ngày đi. Dữ liệu giữ nguyên khi bị từ chối. Quá hạn thì hướng dẫn liên hệ nhân viên.
