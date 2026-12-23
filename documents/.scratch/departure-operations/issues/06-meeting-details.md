# 06: Thiết lập điểm hẹn

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên đặt một điểm tập trung chung cho từng chuyến. Người đặt tour xem đúng hướng dẫn trên chi tiết đơn của mình.

**Blocked by:** [02](./02-departure-operations.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 10, 11, 12, 35 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 1, 9, 26, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Cho phép người có quyền Sửa nhập ngày giờ, tên địa điểm và địa chỉ. Có thể thêm liên kết Google Maps, số liên hệ và lưu ý. Chỉ nhận ngày khởi hành hoặc ngày liền trước theo giờ Việt Nam.
- [x] Hai chuyến cùng hành trình có thể hẹn ở hai nơi khác nhau. Khi chưa thiết lập, chi tiết đơn hiện Sẽ được thông báo trước ngày khởi hành kể cả khi hành trình có địa chỉ giới thiệu.
- [x] Đổi điểm hẹn hoặc đổi chuyến thành công cập nhật đúng thông tin trên chi tiết đơn của nhân viên và khách. Danh sách điều hành hiển thị giờ hẹn và lọc được chuyến thiếu thông tin tập trung.
- [x] Kiểm tra quyền sửa qua BFF, quyền sở hữu đơn của khách và kết quả trên hai giao diện. Lưu giá trị trước, sau, thời gian và tác nhân vào lịch sử chuyến và Nhật ký hệ thống.
