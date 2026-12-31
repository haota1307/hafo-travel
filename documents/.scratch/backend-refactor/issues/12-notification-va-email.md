# 12: Notification và email

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Người nhận xem, đánh dấu đã đọc và quản lý thông báo của mình. Yêu cầu gửi email vẫn được xử lý đúng trạng thái, thông báo quá hạn lưu không xuất hiện lại khi nhận sự kiện cũ.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] So sánh hộp thông báo và số chưa đọc của hai người dùng sau khi nhận, đọc, xóa và cập nhật tùy chọn. Giao lại cùng sự kiện không tạo thêm thông báo ngoài hành vi hiện tại.
- [x] Tách tính mốc thời gian khỏi SQL dọn dữ liệu. Dùng đồng hồ thử để đọc hộp thông báo ngay trước, đúng và sau hạn lưu, rồi phát lại sự kiện cũ.
- [x] Giữ việc cập nhật mốc và xóa bản ghi trong cùng giao dịch. Khi bước xóa thất bại, đối chiếu cả dữ liệu và mốc xử lý để xác minh hoàn tác.
- [x] Với nhà cung cấp email mô phỏng, kiểm tra người nhận, nội dung, trạng thái Chờ gửi, Đã gửi, Gửi thất bại và Gửi lại email. So sánh hành vi thử lại khi nhà cung cấp gián đoạn.

## Kết quả kiểm tra

24 ca đạt trong 6 bộ HTTP về thông báo và email. Một ca trình duyệt Saga chưa bật. PostgreSQL đã xác nhận dữ liệu và mốc cùng hoàn tác khi lệnh xóa lỗi, kiểm tra các biên trước, đúng và sau hạn một mili giây và phát lại sự kiện cũ. Ba ca email Payment qua BFF đạt sau khi bổ sung hai topic đối soát bị thiếu trong fixture. Nhà cung cấp email được mô phỏng.
