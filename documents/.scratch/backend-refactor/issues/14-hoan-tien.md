# 14: Hoàn tiền

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Nhân viên ghi nhận Hoàn tiền thủ công đã thực hiện bên ngoài hệ thống, quản lý Chứng từ hoàn tiền và hủy phiếu ghi sai. Khách thấy đúng khoản đã hoàn trên Đơn đặt tour.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Tách quy tắc tính hạn mức và kiểm tra chứng từ khỏi SQL. Từng bước ghi phiếu và điều chỉnh tổng tiền vẫn dùng đúng giao dịch và khóa hiện tại.
- [x] Đối chiếu Hạn mức hoàn tiền trên Đơn còn hiệu lực và đơn Đã hủy. Thử hoàn một phần, đúng hạn mức, vượt hạn mức và hai yêu cầu đồng thời cho cùng đơn.
- [x] So sánh việc lưu và đọc Chứng từ hoàn tiền với tệp hợp lệ, sai loại, quá dung lượng và người dùng thiếu quyền. Giữ nguyên phạm vi dữ liệu nội bộ hiển thị cho nhân viên và khách.
- [x] Khi lập hoặc hủy Phiếu hoàn tiền, đọc lại tổng tiền đã hoàn, Số tiền còn giữ, Thực thu, Trạng thái hoàn tiền và lịch sử ở Payment và Booking. Phiếu đã hủy vẫn tra cứu được.
- [x] Giữ nguyên cách xử lý khi ghi phiếu thất bại hoặc sự kiện được gửi lại. Việc lập và hủy phiếu chỉ ghi nhận nghiệp vụ nội bộ, không phát lệnh chuyển tiền hoặc thu hồi tiền từ khách.

## Kết quả kiểm tra

Đã đối chiếu 11 mẫu ngày giờ và các ca HTTP Payment cùng Booking về hạn mức, chứng từ, hủy phiếu, gửi lại và tổng tiền. Lượt chạy 3 bộ HTTP có 126 ca đạt, 3 ca trình duyệt chưa bật và 2 ca lỗi đã chạy lại thành công như ghi tại ticket 13. Ca hoàn tiền đồng thời qua cả hai lượt. Dữ liệu thử dùng PostgreSQL và Kafka, không thực hiện lệnh chuyển tiền.
