# 30: Quản lý chi phí và công nợ nội bộ

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên bàn giao từng khoản chi và người nhận xác nhận tiền thực nộp về công ty.

**Blocked by:** [28](./28-handover-tasks.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 59, 60, 63 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 42, 45, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Ghi riêng tiền nhà cung cấp, tạm ứng, cá nhân chi hộ và tiền khách đã thu chưa nộp. Lưu bên liên quan, nội dung, số tiền nếu biết, tình trạng, người phụ trách, hạn và chứng từ. Cho bàn giao hóa đơn chưa về.
- [x] Tiền mặt khách đã trả phải có phiếu thu. Nếu chưa nộp công ty, ghi số đang giữ và giao người nộp. Từ chối người giữ tự xác nhận kể cả qua BFF.
- [x] Hoàn tất chi nhà cung cấp, quyết toán tạm ứng, hoàn chi hộ hoặc nộp tiền cần đúng quyền, kết quả và ảnh hoặc PDF. Không áp điều kiện này cho Phiếu hoàn tiền của khách.
- [x] Đọc lại lịch sử, số tiền từng loại và quyền truy cập chứng từ. Thu khách 100 triệu, hoàn 5 triệu thì Thực thu vẫn 95 triệu sau các khoản nội bộ, kể cả nộp lại tiền mặt.
