# 15: Tra cứu nhân viên phụ trách

**What to build:** Nhân viên có thể chọn và phân công người phụ trách phiếu tư vấn khi Identity tạm thời không phản hồi, không phải nhập lại dữ liệu hoặc gửi lặp thao tác lưu. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [13. Thử lại truy vấn đọc](13-truy-van-doc.md)

**Status:** resolved

- [x] Danh sách lựa chọn người phụ trách dùng chính sách đọc của 13. Với thao tác tạo phiếu quản trị, sửa phiếu và phân công hàng loạt, Booking chỉ thử lại bước đọc nhân viên từ Identity trước khi ghi.
- [x] Khi gặp lỗi tạm thời, bước tra cứu nội bộ thử lại tối đa hai lần sau lượt đầu trong thời gian còn lại. Không lặp lệnh ghi để thử lại bước tra cứu. Không có nhân viên đủ điều kiện hoặc thiếu quyền thì dừng ngay.
- [x] Khi tra cứu phục hồi, lưu đúng người phụ trách một lần trên mỗi phiếu được chọn. Nếu vẫn lỗi, không lưu thay đổi phân công, giữ dữ liệu trên form đang mở và cho phép thử lại theo giao diện hiện có.
- [x] Kiểm thử HTTP qua BFF với Identity tạm gián đoạn, nhân viên không còn hợp lệ và hết thời gian chờ. Đọc lại phiếu đơn và nhóm phiếu để kiểm tra số bản ghi, người phụ trách và dữ liệu cũ khi thất bại.
