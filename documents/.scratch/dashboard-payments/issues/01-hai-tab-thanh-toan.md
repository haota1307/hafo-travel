# 01: Hai trang quản lý thanh toán

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên có quyền mở hai trang từ nhóm Thanh toán để xem yêu cầu và tiền thực nhận riêng biệt, kể cả giao dịch chưa ghép được với đơn.

**Blocked by:** None (can start immediately)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Nhóm Thanh toán có **Yêu cầu thanh toán** và **Giao dịch nhận tiền** với đường dẫn riêng, quyền Xem độc lập. Cả hai trang dùng bảng chung và hỗ trợ tiếng Việt, tiếng Anh.
- [x] Mỗi lần yêu cầu là một dòng, mỗi lần nhận tiền là một dòng. Có thể mở chi tiết từ mã hoặc menu. Không lấy tổng giá trị đơn làm số tiền giao dịch và không suy đoán khách của khoản chưa ghép.
- [x] Đọc dữ liệu thật, phân trang và hiển thị mới nhất trước theo ngày tạo yêu cầu hoặc giờ nhận tiền. Có trạng thái đang tải, trống và lỗi kèm thử lại. Không còn giao dịch mẫu.
- [x] Quyền Xem gồm quyền trang và quyền đọc. Kiểm tra cả trường hợp mở thẳng chi tiết và gọi HTTP thiếu quyền. Giữ bốn cột phân quyền chung, để trống Xóa, không cho xóa lịch sử.
