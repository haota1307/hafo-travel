# 04: Xem danh sách đoàn

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên xem số chỗ của từng đơn đã xác nhận, tìm hành khách và xác định đơn nào cần liên hệ trước giờ đi.

**Blocked by:** [02](./02-departure-operations.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 5, 6, 8, 27 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 1, 3, 8, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đơn 5 chỗ mới có 3 tên hiện đúng 5 dòng, gồm 2 chỗ Chưa bổ sung theo nhóm tuổi. Tính cả trẻ em, em bé, đơn đặt cọc, miễn phí và còn nợ. Không tự thêm người đặt, đơn chờ thanh toán hoặc đã hủy.
- [x] Tìm theo hành khách, nhóm theo mã đơn, lọc nhóm tuổi và tình trạng thông tin. Danh sách chuyến lọc được chuyến có khách thiếu thông tin. Đối chiếu số đủ thông tin trên tổng số khách và số thiếu giữa danh sách và chi tiết.
- [x] Chỉ yêu cầu họ tên và nhóm tuổi để tính đủ. Hiện cảnh báo số tiền còn phải thu, không làm thay đổi trạng thái thanh toán.
- [x] Đơn chờ hủy hoặc đổi vẫn ở chuyến cũ kèm cảnh báo. Đổi thành công chuyển đúng đoàn, đổi thất bại giữ nguyên và hủy đơn loại các chỗ tương ứng. Kiểm tra qua BFF và giao diện sau khi tải lại.
- [x] Chỉ người có quyền Xem mới đọc được danh sách. Khách chỉ thấy hành khách thuộc đơn của mình.
