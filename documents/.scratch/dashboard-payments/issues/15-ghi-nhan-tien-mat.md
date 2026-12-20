# 15: Ghi nhận tiền mặt

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên thu tại quầy lập phiếu cho toàn bộ đơn, khoản cọc hoặc đợt bổ sung mà không cần tạo QR.

**Blocked by:** [07](./07-thu-bo-sung.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Quyền Tạo của trang Yêu cầu thanh toán bao gồm ghi nhận tiền mặt. Chọn đơn, loại thanh toán, số tiền, thời điểm nhận mặc định là hiện tại và ghi chú. Người thu lấy từ tài khoản đăng nhập.
- [x] Từ chối giờ trước lúc tạo đơn hoặc sau hiện tại, khoản vượt hạn mức, cọc không hợp lệ và người thiếu quyền kể cả khi gọi HTTP trực tiếp.
- [x] Một lần xác nhận tạo đủ yêu cầu và giao dịch thành công, không cần duyệt thêm. Khi lỗi không lưu dở dang, thử lại sau mất phản hồi không lập thêm phiếu.
- [x] Chi tiết thể hiện phương thức, số tiền, người thu, thời điểm và ghi chú. Thu cọc hoặc thu đủ tự xác nhận đơn còn hạn, cập nhật số còn phải thu và không trừ thêm chỗ đã xác nhận.
