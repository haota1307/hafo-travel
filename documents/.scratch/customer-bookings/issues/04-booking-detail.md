# 04: Chi tiết đơn đặt tour

**What to build:** Từ thẻ đơn, khách mở trang riêng để xem lịch trình, thông tin đoàn và đối chiếu tiền đã trả.

**Blocked by:** [03. Danh sách Tour đã đặt](03-my-bookings.md)

**Status:** resolved

Đối chiếu [spec đặt tour và thanh toán](../../../specs/customer-bookings.md#tiêu-chí-nghiệm-thu) theo số thứ tự tiêu chí 17, 18, 19, 21 tính từ đầu danh sách.

- [x] Hiển thị đúng mã đơn, trạng thái, hạn giữ chỗ, người đặt, danh sách và tiến độ hành khách, lịch trình, điểm tập trung và cách liên hệ hỗ trợ. Thiếu điểm tập trung hiện “Sẽ được thông báo trước ngày khởi hành”.
- [x] Đối chiếu chi phí, lịch sử giao dịch, số đã thu và số còn phải thu trên đơn chưa trả, đã cọc, trả đủ và miễn phí. Phân biệt trạng thái đơn với trạng thái thanh toán.
- [x] Chỉ trả lịch sử dành cho khách. Không lộ ghi chú nội bộ, dữ liệu đối soát hoặc lịch sử thao tác nhân viên qua trang hay API. Thay mã đơn bằng đơn tài khoản khác không đọc được chi tiết.
- [x] Kiểm tra mở trực tiếp, tải lại, lỗi kết nối và nội dung trên điện thoại ở cả hai ngôn ngữ.
