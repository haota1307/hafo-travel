# 09: Trang danh sách Phiếu hoàn tiền

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên tài chính vào Thanh toán → Phiếu hoàn tiền để xem các khoản đã chi trên nhiều đơn và mở từng phiếu đối chiếu.

**Blocked by:** [02](./02-ghi-nhan-hoan-tien-mat-cho-don-da-huy.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 8, 30, 31, 35. Tiêu chí 18, 21 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Trang độc lập chỉ cần quyền Xem phiếu hoàn. Người thiếu quyền không thấy mục truy cập và không thể đọc danh sách hoặc chi tiết qua URL trực tiếp hay API.
- [x] Mỗi dòng ứng với một phiếu. Hiện mặc định mã phiếu, mã đơn, người đặt tour, tên tour, số tiền, hình thức, lý do, trạng thái phiếu, thời điểm hoàn và người ghi nhận.
- [x] Dùng bảng và cách mở chi tiết của các trang thanh toán hiện có. Phân trang dữ liệu thật và phân biệt Còn hiệu lực với Đã hủy. Không cung cấp hủy hàng loạt.
- [x] Trên trình duyệt, tạo phiếu từ chi tiết đơn, tìm đúng dòng trong danh sách rồi mở lại phiếu. Đối chiếu mã, thông tin đơn, người ghi nhận, số tiền và các mốc thời gian với kết quả đọc qua BFF.
- [x] Dùng dữ liệu nhiều hơn một trang để kiểm tra chuyển trang và hiển thị khi danh sách trống. Người chỉ có quyền Xem không thể thay đổi phiếu.
