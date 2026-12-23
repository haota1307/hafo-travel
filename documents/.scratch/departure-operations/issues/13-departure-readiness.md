# 13: Kiểm tra trước khi chốt đoàn

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Trước khi xác nhận khởi hành, nhân viên xem danh sách đơn và yêu cầu cần giải quyết để biết vì sao đoàn chưa thể chốt.

**Blocked by:** [04](./04-passenger-manifest.md), [11](./11-start-gathering.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 28, 29, 30 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 20, 21, 22 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Ở chuyến Đang tập trung, người có quyền Xác nhận khởi hành kiểm tra được điều kiện qua màn hình và BFF. Việc kiểm tra không tự hủy hoặc xác nhận đơn, không chuyển trạng thái chuyến.
- [x] Chuyến tập trung 22:00 có đơn giữ chỗ còn hạn đến 23:59 báo chưa thể chốt và chỉ đúng mã đơn. Không coi đơn đã xác nhận còn nợ là đơn đang giữ chỗ.
- [x] Kiểm tra riêng yêu cầu hủy, đổi đi, đổi đến đang chờ. Nêu rõ đơn và yêu cầu tương ứng ở cả hai chuyến liên quan. Chỉ người có quyền nghiệp vụ hiện có mới xử lý được đơn hoặc yêu cầu.
- [x] Sau khi giải quyết từng vướng mắc, kiểm tra lại cho kết quả hiện tại. Khi hết vướng mắc cho biết có thể tiếp tục xác nhận, kể cả khi còn chỗ thiếu tên cần xác nhận vắng.
