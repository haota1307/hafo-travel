# 26: Lịch sử và Nhật ký hệ thống

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Quản lý lần theo một khoản thu từ yêu cầu đến kết quả xử lý trong lịch sử nghiệp vụ và Nhật ký hệ thống, đúng người và đúng mức chi tiết.

**Blocked by:** [12](./12-huy-hang-loat.md), [13](./13-han-giu-cho-va-cap-lai-qr.md), [16](./16-doi-qr-sang-tien-mat.md), [17](./17-huy-phieu-thu-sai.md), [18](./18-ghep-giao-dich.md), [19](./19-dong-doi-soat.md), [20](./20-dong-bo-sepay.md), [21](./21-dieu-chinh-gia-tri-don.md), [22](./22-huy-don-va-het-han-giu-cho.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Tra được tạo, cấp lại QR, hết hạn, hủy đơn lẻ và hàng loạt, nhận tiền, thu và hủy phiếu tiền mặt, đối soát, đồng bộ có thay đổi và tự xác nhận đơn. Phân biệt thao tác nhân viên với tác vụ tự động.
- [x] Đối chiếu từng mã, thời điểm, thay đổi trạng thái và tác nhân giữa lịch sử yêu cầu, giao dịch, đơn và Nhật ký hệ thống. Kiểm tra cả khi điều chỉnh giá trị hoặc hủy đơn làm hủy nhiều QR.
- [x] Lý do tự nhập nằm trong lịch sử nghiệp vụ được cấp quyền. Nhật ký chung chỉ có thông tin cho phép theo ADR 0008 và quy ước Nhật ký hệ thống, không có số tiền, tài khoản ngân hàng, nội dung chuyển khoản hay ghi chú tự do.
- [x] Đọc lại qua HTTP sau khi Kafka xử lý. Gửi lại sự kiện, webhook trùng hoặc đồng bộ không phát sinh thay đổi không tạo nhật ký trùng. Kiểm tra quyền truy cập trực tiếp và giao diện.
