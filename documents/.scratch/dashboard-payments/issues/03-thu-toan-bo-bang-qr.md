# 03: Thu toàn bộ bằng QR

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên chọn đơn đặt tour có sẵn và lấy QR chuyển khoản cho toàn bộ số tiền còn phải thu.

**Blocked by:** [01](./01-hai-tab-thanh-toan.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Từ **Tạo yêu cầu thanh toán**, chọn đúng đơn, xem giá trị, đã thu, đang chờ và còn phải thu. Tạo yêu cầu chờ có mã thanh toán duy nhất cho số tiền hợp lệ bằng VNĐ.
- [x] Không thu trên đơn đã hủy, hết hiệu lực, miễn phí hoặc đã trả đủ. Tính cả khoản đang chờ để chặn yêu cầu vượt giá trị đơn. Cho thu công nợ của đơn đã xác nhận cả trong và sau ngày khởi hành.
- [x] QR mặc định 15 phút, cho chỉnh hạn trong giới hạn giữ chỗ khi áp dụng. Xem, tải QR và sao chép đúng tài khoản nhận, số tiền, nội dung chuyển khoản. Đơn đã xác nhận không bị giới hạn bởi hạn giữ chỗ cũ.
- [x] Thử lại sau khi mất phản hồi trả đúng yêu cầu cũ, không sinh khoản thu hoặc mã mới. Lịch sử thể hiện người tạo và thời điểm.
- [x] Quyền Tạo cho tạo yêu cầu. Người chỉ có Xem không tạo được qua giao diện hoặc HTTP. Không tự cấp quyền thu tiền mặt, đối soát hoặc đồng bộ.
