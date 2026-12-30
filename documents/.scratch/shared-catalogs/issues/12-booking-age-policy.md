# 12: Bảo toàn chính sách khi đặt và đổi chuyến

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Người đặt tour thấy nhóm khách theo tuổi vào ngày khởi hành. Nhân viên đổi chuyến với đúng mốc tuổi mà không làm mất chỗ cũ khi thông tin không phù hợp.

**Blocked by:** [10](10-tour-age-policy.md)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 30, 31, 32, 33, 39 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 9, 11, 14, 15, 24 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Với Tiêu chuẩn, kiểm tra hành khách ngay trước và đúng sinh nhật 2 và 12 tuổi vào ngày đi. Khách dưới 2 tuổi thuộc nhóm em bé, đủ 2 đến dưới 12 thuộc nhóm trẻ em, đủ 12 thuộc nhóm người lớn.
- [x] Giao diện khách dùng ngôn ngữ đang xem để diễn đạt nhóm và mốc tuổi, không lộ tên chính sách nội bộ. Giá từng nhóm lấy từ lịch khởi hành.
- [x] Tạo đơn cho khách 11 tuổi trước và sau khi hành trình đổi mốc người lớn từ 12 xuống 10. Đơn cũ kể cả đơn chờ thanh toán giữ nhóm trẻ em, đơn mới dùng nhóm người lớn. Đọc lại đơn cũ sau chuyển đổi vẫn thấy đúng mốc đã lưu.
- [x] Đổi ngày cùng hành trình giữ mốc trên đơn. Đổi sang hành trình khác kiểm tra và lưu mốc của hành trình đích. Cả hai trường hợp đều kiểm tra tuổi tại ngày khởi hành mới.
- [x] Thử đổi sang ngày khiến hành khách vượt nhóm tuổi. Khi bị từ chối, đọc lại qua HTTP xác nhận đơn, lịch sử và số chỗ trên cả hai chuyến giữ nguyên.
