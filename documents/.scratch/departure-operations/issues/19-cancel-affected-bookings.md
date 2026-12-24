# 19: Xử lý đơn khi hủy chuyến

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Mỗi đơn nhận đúng kết quả khi chuyến bị hủy, đồng thời dừng thu và nhắc khách cho lịch cũ.

**Blocked by:** [18](./18-cancel-departure.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 39, 40, 41, 42 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 32, 33, 34 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đối chiếu Dashboard và BFF trên cùng chuyến. Đơn giữ chỗ chưa thu tự hủy và trả chỗ. Đơn miễn phí, đã xác nhận chưa thu, đã cọc hoặc trả đủ vẫn giữ mã và lịch sử để chọn phương án.
- [x] Chấp thuận yêu cầu hủy đang chờ, hủy đơn và ghi nhận chờ hoàn nếu còn giữ tiền. Giữ nguyện vọng đổi đi không tự chuyển. Từ chối yêu cầu chuyển đến, giữ đơn và chỗ ở chuyến gốc.
- [x] Hủy QR và yêu cầu thanh toán đang chờ, chặn thu thêm, dừng nhắc thanh toán và các thư điều hành cũ kể cả thư đang đợi gửi.
- [x] Qua ngày đi cũ vẫn đọc và xử lý được các trường hợp do hủy chuyến. Giữ hạn của đơn thông thường. Thử lại hoặc nhận thanh toán đồng thời không làm mất giao dịch hay xử lý lặp.
