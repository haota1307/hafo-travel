# 15: Trạng thái và hạn giữ chỗ

**What to build:** Điều hành viên phân biệt gia hạn giữ chỗ, xác nhận, hủy thủ công và tự hủy khi hết hạn, kể cả lúc nhân viên đang sửa đơn. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 13

**Status:** resolved

- [x] Gia hạn, xác nhận và hủy thủ công qua BFF ghi đúng tác nhân, mã đơn và thay đổi hạn hoặc trạng thái tương ứng. Không ghi thao tác bị từ chối khi đơn không đổi.
- [x] Dùng đồng hồ kiểm thử cho đơn Chờ thanh toán quá hạn. Tác vụ nền tự hủy tạo một mục với tác nhân hệ thống và lý do hết hạn giữ chỗ. Chạy lại không tạo thêm mục.
- [x] Khi nhân viên sửa đơn quá hạn và hệ thống đã lưu hủy đơn rồi trả lỗi, chỉ ghi mục tự hủy. Kiểm tra trường hợp tác vụ nền và yêu cầu người dùng cùng phát hiện hết hạn.
- [x] Tra cứu trên dashboard VI/EN theo mã đơn và loại tác nhân. Trạng thái khớp với lịch sử riêng của đơn và không hiển thị dữ liệu hành khách.
