# 24: Theo dõi hoàn tiền do hủy chuyến

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên xác nhận khoản cần hoàn rồi theo dõi từng lần thực trả qua Phiếu hoàn tiền thủ công.

**Blocked by:** [21](./21-cancellation-follow-up.md), [23](./23-replacement-departure.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 41, 45, 51, 53 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 36, 37, 39, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Khách chọn hoàn thì hủy đơn và hoàn toàn bộ tiền còn giữ không phí. Đơn đổi thành công chỉ hoàn phần thừa, vẫn hiệu lực. Khoản chờ hoàn thấy được từ cả chuyến và danh sách đơn.
- [x] Xác minh bên ngoài, thiếu thông tin thì ghi lý do và giữ hạn. Chỉ lập phiếu sau khi trả tiền mặt hoặc chuyển khoản, cho bổ sung chứng từ sau. Không lưu tài khoản ngân hàng, không phát lệnh chi tự động.
- [x] Thu 10 triệu đã hoàn 2 triệu thì còn tối đa 8 triệu. Kiểm tra quyền lập phiếu, nhiều lần hoàn, vượt hạn mức và số dư qua BFF. Chỉ hết chờ hoàn khi trả đủ.
- [x] Tính hết ngày làm việc thứ ba từ ngày kế tiếp theo giờ Việt Nam, bỏ thứ Bảy và Chủ nhật. Xác nhận thứ Năm thì hạn hết thứ Ba tuần sau. Hoàn một phần không dời hạn, quá hạn vẫn trả được.
- [x] Đơn giữ 5 triệu chuyển sang chuyến 4 triệu rồi chuyến đó bị hủy. Tổng hoàn tối đa vẫn 5 triệu dù 1 triệu chênh lệch đã trả hoặc đang chờ.
