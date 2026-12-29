# 14: Hoàn tiền và đính chính

**Spec:** [Thông báo trong ứng dụng](../../../specs/in-app-notifications.md)

**What to build:** Nhân viên biết đơn nào còn cần hoàn tiền. Khách theo dõi từng khoản đã hoàn và nhận đính chính khi phiếu đã thông báo bị hủy.

**Blocked by:** [02](./02-dashboard-inquiries.md)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/in-app-notifications.md#câu-chuyện-người-dùng) số 4, 10, 13, 26 và [tiêu chí nghiệm thu](../../../specs/in-app-notifications.md#tiêu-chí-nghiệm-thu) số 1, 4, 6, 13, 16, tính liên tục từ đầu mỗi danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Phát sinh nghĩa vụ cần hoàn làm người phụ trách hoặc nhóm đủ quyền nhận mục mở đúng đơn. Ghi nhận phiếu và phát lại dữ liệu lịch sử không tự tạo nghĩa vụ hoàn mới.
- [x] Hoàn một phần giữ đúng tình trạng công việc. Hoàn đủ chuyển việc thành Đã xử lý. Nếu hủy phiếu khiến nghĩa vụ phát sinh lại, tình trạng phản ánh số tiền thực tế còn phải hoàn.
- [x] Thực hiện hai lần hoàn hợp lệ qua nghiệp vụ hoàn tiền. Sau khi Booking ghi nhận, chủ đơn thấy hai mục riêng với đúng khoản hoàn. Tài khoản chỉ trùng email liên hệ không nhận nội dung tài chính.
- [x] Hủy một phiếu đã thông báo tạo một đính chính cho đúng khoản. Thử lại cùng thao tác không lặp thông báo hoặc đặt lại trạng thái đọc.
- [x] Đối chiếu lịch sử qua HTTP và chi tiết trên website. Lỗi email không cản trở thông báo in-app và việc ghi nhận phiếu không phụ thuộc kết quả phân phối.
