# 12: Hủy hàng loạt

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên hủy các yêu cầu đang chờ đã chọn qua nhiều trang và biết số thành công, thất bại sau một lần xác nhận.

**Blocked by:** [10](./10-chon-nhieu-dong-va-xuat-csv.md), [11](./11-huy-mot-yeu-cau.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Chỉ hiện thao tác trên trang yêu cầu với quyền Sửa. Bắt buộc nhập lý do và xác nhận. Đóng hộp thoại không gửi yêu cầu hủy.
- [x] Một lần xác nhận chỉ gửi một yêu cầu API cho cả danh sách. Xử lý theo lô, kiểm tra lại điều kiện của từng dòng và trả kết quả từng yêu cầu.
- [x] Khi một trong ba yêu cầu vừa được thanh toán, hai yêu cầu còn chờ bị hủy, màn hình báo hai thành công và một thất bại. Đọc lại thấy khoản thành công giữ nguyên.
- [x] Lịch sử truy được các yêu cầu đã hủy, người thao tác và lý do. Từ chối gọi trực tiếp khi thiếu quyền.
