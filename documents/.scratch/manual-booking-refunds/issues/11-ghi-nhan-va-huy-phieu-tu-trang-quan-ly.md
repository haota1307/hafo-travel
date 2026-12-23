# 11: Ghi nhận và hủy phiếu từ trang quản lý

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên có thể chọn đơn, lập hoặc hủy một phiếu ngay trên trang Phiếu hoàn tiền và đối chiếu kết quả từ chi tiết đơn.

**Blocked by:** [07](./07-huy-phieu-hoan-tien.md), [09](./09-trang-danh-sach-phieu-hoan-tien.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 1, 2, 21, 30, 35. Tiêu chí 13, 18, 20, 21, 22 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Chọn đúng đơn trước khi lập phiếu, thấy số còn giữ và hạn mức. Thao tác dùng cùng biểu mẫu, quy tắc hạn mức, lý do và điều kiện ghi nhận với chi tiết đơn.
- [x] Thiếu một trong các quyền Tạo phiếu hoàn, Xem đơn đặt tour, Xem yêu cầu thanh toán thì không thể lập phiếu ở cả hai màn hình hoặc qua API. Quyền Xem phiếu riêng vẫn cho phép tra cứu danh sách.
- [x] Người có quyền Sửa phiếu hoàn hủy từng phiếu còn hiệu lực sau khi nhập lý do và xác nhận. Không cho hủy hàng loạt.
- [x] Trên trình duyệt, lập phiếu từ trang quản lý, mở đơn kiểm tra lịch sử rồi hủy từ trang quản lý. Đọc lại cả hai nơi qua BFF thấy cùng mã, hiệu lực, lý do, tổng đã hoàn và hạn mức.
