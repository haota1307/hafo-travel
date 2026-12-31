# 07: Điều hành chuyến

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Nhân viên cập nhật Thông tin tập trung, quản lý Danh sách đoàn, Điểm danh và chuyển trạng thái chuyến. Khách vẫn nhận đúng thông tin của chuyến mình đã đặt.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Tách quy tắc về ngày, giờ và địa điểm tập trung khỏi việc ghi dữ liệu. Giữ riêng kiểm tra quyền của nhân viên và phạm vi đọc của khách.
- [x] Đối chiếu ngày tập trung, giờ và liên kết bản đồ. Giờ 08:05 hợp lệ, 0805 bị từ chối. Đọc lại qua API của nhân viên và của khách có quyền xem.
- [x] Đọc và xuất Danh sách đoàn với hành khách thiếu thông tin, trùng tên và đã được thay. Kiểm tra điểm danh từng người và theo nhóm vẫn gắn đúng định danh.
- [x] So sánh quyền, trạng thái, lịch sử điều hành và thông báo khi bắt đầu tập trung, khởi hành, mở lại hoặc hủy chuyến. Kiểm tra cả thao tác bị từ chối do trạng thái hiện tại.
- [x] Khi không thể ghi nhật ký, xác minh thay đổi thông tin chuyến và lịch sử cùng hoàn tác. Tách quy tắc chuyển trạng thái khỏi SQL, giữ nguyên khóa và thứ tự ghi.

## Kết quả kiểm tra

8 bộ test BFF với 42/42 ca đạt sau khi tách kiểm tra điểm tập trung, điều kiện chuyển trạng thái và phân loại đơn khi hủy chuyến. Đã kiểm tra 08:05 và 0805, quyền xem, danh sách đoàn, xuất file, điểm danh, hoàn tác khi ghi nhật ký thất bại và các thao tác cạnh tranh. Lượt này không bật Kafka thông báo, ca nhắc việc thuộc ticket 08.
