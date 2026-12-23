# 10: Tìm kiếm và lọc phiếu hoàn tiền

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên tìm một khoản hoàn theo thông tin khách hoặc chứng từ và lọc các khoản đã chi trong một khoảng thời gian.

**Blocked by:** [03](./03-ghi-nhan-hoan-tien-chuyen-khoan.md), [09](./09-trang-danh-sach-phieu-hoan-tien.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 32, 33. Tiêu chí 21, 22 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Tìm theo mã phiếu, mã đơn, tên hoặc số điện thoại người đặt và mã giao dịch ngân hàng. Tìm theo mã ngân hàng vẫn đúng khi cột mã đang ẩn.
- [x] Lọc theo khoảng ngày thực trả theo giờ Việt Nam, hình thức hoàn, lý do, trạng thái phiếu và người ghi nhận. Phân biệt ngày thực trả với ngày nhập phiếu.
- [x] Kết hợp từ khóa và nhiều bộ lọc trên toàn bộ kết quả trước khi phân trang. Khi chuyển trang vẫn giữ điều kiện, số dòng và tổng số kết quả khớp với truy vấn.
- [x] Kiểm thử qua BFF với phiếu có cùng người đặt, khác ngày và trạng thái. Đối chiếu kết quả với danh sách trên giao diện, kể cả khi không có dòng phù hợp.
