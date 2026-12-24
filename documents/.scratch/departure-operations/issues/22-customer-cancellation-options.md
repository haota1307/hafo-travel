# 22: Khách lựa chọn phương án xử lý

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Chủ đơn xem lý do hủy và gửi lựa chọn từ website để nhân viên tiếp nhận trên đơn.

**Blocked by:** [19](./19-cancel-affected-bookings.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 40, 41, 42, 43, 44, 67 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 33, 34, 35, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đơn giữ chỗ đã hủy hướng dẫn đặt lại. Đơn miễn phí hoặc chưa thu đã xác nhận cho đổi hoặc hủy. Đơn có tiền còn giữ cho đổi hoặc yêu cầu hoàn toàn bộ.
- [x] Chỉ đề nghị lịch cùng tour đủ chỗ, hiển thị chênh lệch và hướng dẫn liên hệ khi muốn đổi khác tour. Chưa giữ chỗ hoặc tự chuyển khi gửi.
- [x] Nhân viên đọc được lựa chọn mới nhất. Cho rút hoặc thay đổi trước khi xác nhận, kể cả sau ngày đi cũ. Nếu thao tác đồng thời chỉ ghi nhận một kết quả hợp lệ. Sau xác nhận chặn thay đổi lựa chọn cũ.
- [x] Thử HTTP với chủ đơn, tài khoản khác và email trùng liên hệ. Chỉ chủ đơn được xem và gửi, không trả dữ liệu nội bộ.
