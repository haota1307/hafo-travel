# 23: Đổi chuyến do Hafo hủy

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên đổi từng đơn theo phương án khách đồng ý và giữ được dấu vết của từng chuyến trước đó.

**Blocked by:** [21](./21-cancellation-follow-up.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 42, 44, 45, 53 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 34, 35, 36 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Cho đổi cùng hoặc khác tour, không giới hạn khoảng cách ngày và cho xử lý sau ngày đi cũ. Chỉ người có quyền đổi đơn thực hiện được từ Dashboard và BFF.
- [x] Kiểm tra lại trạng thái bán, chưa xuất phát, nhóm tuổi, chỗ cả đơn và giá khi xác nhận. Nếu hết chỗ hoặc giá khác thỏa thuận, giữ đơn để trao đổi lại. Không chuyển một phần khi có tranh chấp chỗ.
- [x] Giữ mã đơn, lịch sử, phụ thu và giảm giá. Với 5 triệu còn giữ, chuyến mới 5,5 triệu giảm hỗ trợ 300.000 đồng có lý do thì thu thêm 200.000 đồng. Giá mới 4 triệu thì giữ đơn hiệu lực và ghi nhận thừa 1 triệu.
- [x] Đổi thành công áp dụng chính sách chuyến mới. Khi chuyến mới cũng hủy, mở lần xử lý khác cho cùng mã đơn và tra được kết quả lần trước.
