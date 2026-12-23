# 12: Tùy chỉnh cột và xuất CSV

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên chọn đúng các cột và phiếu cần đối chiếu qua nhiều trang rồi tải xuống một tệp CSV.

**Blocked by:** [09](./09-trang-danh-sach-phieu-hoan-tien.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 34, 35. Tiêu chí 18, 21, 22 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Cho ẩn hiện cột theo cách dùng của Giao dịch nhận tiền. Mã giao dịch ngân hàng và thời điểm ghi nhận mặc định ẩn và có thể bật riêng.
- [x] Chọn nhiều dòng trên hai trang, quay lại bỏ chọn một dòng rồi xuất. CSV chỉ chứa những phiếu còn được chọn, mỗi phiếu một lần, theo các cột đang hiện.
- [x] Người có quyền Xem phiếu có thể xuất dù không có quyền Tạo hoặc Sửa. Thiếu quyền Xem không thể lấy dữ liệu xuất. Không đưa nội dung hoặc đường dẫn chứng từ vào CSV.
- [x] Trên trình duyệt, mở tệp thực tế tải về và đối chiếu tiêu đề, mã phiếu, tiếng Việt, số tiền và thời điểm với dữ liệu qua BFF. Kiểm tra cả trường hợp người dùng thay đổi cột trước khi xuất.
