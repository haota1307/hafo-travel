# 02: Ghi nhận hoàn tiền mặt cho đơn đã hủy

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên đã trả tiền mặt cho khách lập phiếu ngay trên đơn đã hủy, xem lịch sử và biết ngay số tiền còn có thể hoàn.

**Blocked by:** [01](./01-xem-han-muc-hoan-tien-tren-don.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 1, 5, 6, 7, 8, 9, 10, 17, 25, 28, 30, 35, 36. Tiêu chí 2, 3, 4, 5, 6, 12, 15, 18, 19, 20 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Thêm dòng **Phiếu hoàn tiền** trong nhóm Thanh toán với Xem, Tạo, Sửa và không hỗ trợ Xóa. Quyền thu tiền hiện có không tự cấp quyền hoàn tiền. Ghi nhận cần Tạo phiếu hoàn, Xem đơn đặt tour và Xem yêu cầu thanh toán.
- [x] Chỉ ghi nhận khi còn hạn mức. Phiếu có mã riêng, đúng đơn, người lập theo phiên đăng nhập, thời điểm ghi nhận và thời điểm thực trả mặc định hiện tại. Bắt buộc số tiền dương không vượt hạn mức, hình thức, thời điểm thực trả và lý do.
- [x] Cho chọn Hủy đơn đặt tour, Đổi chuyến, Điều chỉnh giá trị đơn, Khách thanh toán thừa hoặc Khác. Chọn sẵn lý do khi xác định được. Khác bắt buộc nhập nội dung. Có thể ghi chú thỏa thuận giữ lại tiền và lập phiếu không kèm chứng từ.
- [x] Đơn thu 3 triệu đồng tiền mặt và 7 triệu đồng chuyển khoản cho phép hoàn một lần 5 triệu đồng tiền mặt. Không cần chọn giao dịch gốc. Lịch sử thu, trạng thái đơn và chỗ giữ không thay đổi.
- [x] Với đơn đã thu 10 triệu đồng, lần lượt hoàn 3 và 5 triệu đồng thì còn có thể hoàn 2 triệu đồng, trạng thái Đã hoàn một phần và còn phải thu 0 đồng. Hoàn nốt 2 triệu đồng chuyển sang Đã hoàn toàn bộ và chặn hoàn thêm.
- [x] Đọc lại qua BFF và trên đơn thấy từng phiếu, tổng tiền và trạng thái khớp nhau. Cần thêm Xem phiếu hoàn để mở lịch sử và chi tiết. Kiểm tra thiếu từng quyền tạo qua HTTP, không có phiếu nào phát sinh.
