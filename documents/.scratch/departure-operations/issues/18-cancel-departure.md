# 18: Hủy chuyến và đóng bán

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên xem trước ảnh hưởng và xác nhận hủy chuyến chưa xuất phát ngay trong Điều hành chuyến.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 36, 37, 38 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 31, 32, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đổi tên menu và các điểm vào từ Lịch khởi hành, Tổng quan. Giữ bốn cột quyền. Người chỉ có Xem không hủy được qua Dashboard hoặc BFF, người có Sửa xác nhận trực tiếp.
- [x] Cho phép hủy khi Chuẩn bị hoặc Đang tập trung dù đã qua giờ hẹn, đang mở hoặc đóng bán. Đóng bán riêng vẫn giữ chuyến. Chặn hủy khi đoàn đã đi, kể cả mở lại điểm danh, đã hoàn thành hoặc đã hủy.
- [x] Xem số đơn giữ chỗ, đã xác nhận, hành khách và tổng tiền còn giữ theo quyền. Chọn một trong bảy lý do theo spec và nhập giải thích cho khách. Ghi chú nội bộ tùy chọn. Thiếu dữ liệu hoặc số liệu ảnh hưởng thay đổi thì chưa hủy.
- [x] Đọc lại thấy Đã hủy, đóng bán vĩnh viễn, lịch sử có người, giờ, lý do và số liệu lúc hủy. Loại khỏi cảnh báo chuẩn bị trên Tổng quan. Chặn mở bán, khôi phục, nhận đơn và chuyển khách đến.
- [x] Chạy đồng thời hủy và chốt đoàn qua HTTP chỉ cho một kết quả hợp lệ. Thử lại không tạo lần hủy thứ hai.
