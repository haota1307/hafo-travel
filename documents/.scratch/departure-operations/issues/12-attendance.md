# 12: Điểm danh tại điểm hẹn

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên dùng điện thoại điểm danh từng người hoặc nhóm cùng đơn, sửa nhầm và đối chiếu được số thực tế khi danh sách thay đổi.

**Blocked by:** [05](./05-manage-passengers.md), [11](./11-start-gathering.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 22, 23, 24, 25, 26, 27, 35, 36 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 5, 6, 7, 8, 18, 19, 20, 26, 27, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ người có quyền Điểm danh thao tác trong trạng thái Đang tập trung. Ghi nhận Chưa điểm danh, Có mặt hoặc Vắng mặt. Thử từng người, cả nhóm và sửa nhầm trên điện thoại, đối chiếu số đếm trên danh sách chuyến, chi tiết chuyến và kết quả từng người trong đơn nội bộ.
- [x] Chỗ trống không được đánh dấu có mặt kể cả theo nhóm. Cho nhập nhanh họ tên và nhóm tuổi nếu có quyền sửa đơn. Người chỉ có quyền xem và điểm danh vẫn ghi nhận được khách đủ thông tin nhưng không thể sửa hoặc thay người.
- [x] Đơn xác nhận sát giờ hiện ngay với kết quả Chưa điểm danh. Khách còn nợ vẫn điểm danh được, hiển thị cảnh báo khoản thiếu và không tạo giao dịch.
- [x] Với đơn cũ có người trùng tên, sửa tên hoặc đổi thứ tự giữ kết quả đúng người. Thay người chỉ đặt lại kết quả của người thay thế. Xóa người đã có mặt yêu cầu xác nhận, chọn quay lại giữ nguyên. Từ chối danh sách trùng mã hoặc mã từ đơn khác mà không mất kết quả.
- [x] Đổi chuyến thành công yêu cầu điểm danh lại ở chuyến mới. Hủy đơn loại người khỏi đoàn và giữ lịch sử. Khi đổi thất bại, danh sách và điểm danh cũ vẫn nguyên vẹn.
- [x] Đọc lại qua BFF và giao diện sau khi tải lại. Lịch sử chuyến và Nhật ký hệ thống ghi từng lần điểm danh, sửa kết quả, thời gian và tác nhân. Trang và API của khách không lộ kết quả điểm danh.
