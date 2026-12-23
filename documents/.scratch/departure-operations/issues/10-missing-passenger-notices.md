# 10: Nhắc bổ sung hành khách

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên chủ động nhắc các đơn thiếu danh sách. Người đặt biết còn thiếu bao nhiêu người và cách bổ sung.

**Blocked by:** [07](./07-manual-reminders.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 6, 16, 18 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 14, 16, 26 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ gửi thủ công theo quyền Gửi thông báo. Chọn các đơn còn thiếu, kiểm tra lại số lượng trước khi gửi. Đơn 5 chỗ đã đủ thông tin 3 người nhận thư báo thiếu 2 người. Không gửi nội dung đã lỗi thời cho đơn vừa bổ sung đủ.
- [x] Với tài khoản sở hữu đơn còn quyền sửa, liên kết dẫn đến đúng chi tiết đơn. Khi hết quyền sửa hoặc chưa liên kết tài khoản, thư hướng dẫn liên hệ nhân viên.
- [x] Kiểm tra nội dung tại đầu ra thử nghiệm của Notification và lịch sử gửi từng đơn. Trùng email không cấp quyền xem đơn. Đến mốc nhắc khởi hành không tự phát sinh thư nhắc bổ sung.
