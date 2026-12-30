# 05: Chọn Điểm tập trung cho chuyến

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Nhân viên điều hành thiết lập một điểm hẹn chung cho chuyến từ danh mục hoặc nhập riêng và có thể tùy chỉnh theo đoàn.

**Blocked by:** [04](04-meeting-point-catalog.md)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 10, 13, 16, 17, 18, 36, 39 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 2, 3, 6, 7, 8, 12, 15, 21, 27 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Người được sửa thông tin tập trung có thể chọn mà không cần quyền quản trị danh mục. Tìm được điểm đang hoạt động tại TP.HCM theo tên hoặc địa chỉ cho chuyến đi Đà Lạt. Không cho chọn mới mục đã ngừng sử dụng.
- [x] Chỉ người có quyền Tạo được thêm nhanh. Thành công tự chọn điểm mới, giữ thông tin đang nhập. Thử gọi tạo trực tiếp khi thiếu quyền và xác nhận bị từ chối.
- [x] Hai chuyến chọn cùng điểm có thể lưu giờ, số liên hệ và lưu ý khác nhau. Đọc lại từng chuyến thấy tên, hướng dẫn VI/EN, địa chỉ và bản đồ đã áp dụng. Giữ giới hạn ngày giờ và quyền sửa theo trạng thái điều hành.
- [x] Chỉnh riêng địa chỉ sau khi chọn giữ liên kết và nhãn Đã tùy chỉnh. Mục gốc và chuyến khác không đổi. Sửa mục gốc không tự sửa chuyến. Không cho xóa mục còn liên kết kể cả khi đã tùy chỉnh.
- [x] Nhập riêng không tạo mục dùng chung. Đọc lại chuyến cũ sau chuyển đổi thấy đầy đủ thông tin ban đầu, không tự gắn hoặc tạo điểm trong danh mục.
