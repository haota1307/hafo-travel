# 11: Audit và lịch sử thay đổi

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Nhân viên đủ quyền tra cứu Nhật ký hệ thống, xác định Tác nhân và xem thay đổi trước, sau. Khi gửi lại sự kiện, lịch sử không xuất hiện thêm bản ghi trùng.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Tách bước chuẩn hóa bộ lọc và xử lý ký tự đặc biệt khỏi truy vấn. Mapper chỉ trả đúng các trường hiển thị cho người tra cứu.
- [x] Đối chiếu tìm kiếm theo tên có dấu, chữ hoa, chữ thường và ký tự đặc biệt. Giữ cách xử lý chuỗi tìm kiếm, lọc theo thời gian, phân trang, thứ tự và tổng số bản ghi.
- [x] So sánh trường được phép hiển thị, Tác nhân, thời điểm và giá trị trước, sau trên cùng tập sự kiện. Kiểm tra phiên chưa đăng nhập và tài khoản thiếu quyền.
- [x] Kiểm tra thay đổi nghiệp vụ và mục chờ ghi nhật ký nằm trong cùng giao dịch. Khi ghi mục chờ thất bại, dữ liệu nghiệp vụ liên quan phải được hoàn tác như trước.
- [x] Giao lại cùng mã sự kiện sau gián đoạn và đọc lại lịch sử qua BFF. Số bản ghi, dữ liệu và việc xác nhận sự kiện khớp với cơ chế chống trùng hiện tại.

## Kết quả kiểm tra

41/41 ca Audit, lịch sử HTTP và outbox đạt với MongoDB và Kafka, bao gồm khôi phục sau khi Kafka đã xóa sự kiện hết hạn. Đã kiểm tra tên có dấu, ký tự đặc biệt, quyền, bộ lọc, phân trang, dữ liệu trả về và chống ghi trùng. Các ca ghi nhật ký thất bại trong Identity và Booking đã xác minh hoàn tác cùng dữ liệu nghiệp vụ.
