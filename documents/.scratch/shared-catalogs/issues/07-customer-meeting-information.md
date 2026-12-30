# 07: Đồng bộ thông tin tập trung cho khách

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Người đặt tour nhận đúng thông tin tập trung đã lưu trên chuyến trong chi tiết đơn và thư điều hành, kể cả khi điểm hẹn thiếu bản dịch.

**Blocked by:** [05](05-departure-meeting-selection.md)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 16, 22, 23 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 8, 13, 24 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đối chiếu chi tiết đơn của nhân viên, người đặt tour và email nhắc khởi hành với điểm hẹn trên chuyến. Kiểm tra cả điểm từ danh mục và điểm nhập riêng.
- [x] Khi có tên tiếng Anh nhưng thiếu hướng dẫn tiếng Anh, khách xem tên tiếng Anh kèm hướng dẫn tiếng Việt trên chi tiết đơn và email. Giữ địa chỉ, bản đồ, số liên hệ và lưu ý của chuyến.
- [x] Sửa mục gốc không thay đổi nội dung khách đang xem và không gửi thông báo. Khi lưu thay đổi ngày giờ, tên hoặc địa chỉ điểm hẹn đã thiết lập trên chuyến, nhân viên được chọn gửi hoặc không gửi email.
- [x] Thử cả hai lựa chọn, đối chiếu người nhận, nội dung và lịch sử. Giữ thông báo trong ứng dụng theo quy tắc hiện có, không gửi thư nhắc với điểm hẹn đã lỗi thời.
- [x] Gọi cập nhật sau khi chuyến khởi hành bị từ chối. Điểm hẹn của khách và lịch sử thông báo giữ nguyên.
