# 06: Quản lý và thay đổi đơn

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Nhân viên xác nhận, cập nhật hoặc hủy đơn và xử lý yêu cầu từ khách. Khách chỉ xem, sửa hoặc gửi yêu cầu cho đơn thuộc phạm vi được phép.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Tách theo trách nhiệm xác nhận, hủy, đổi chuyến và xử lý yêu cầu của khách. Đối chiếu quyền, điều kiện trạng thái và lỗi trả về trước khi rút gọn các nhánh xử lý.
- [x] So sánh chi tiết đơn, danh sách, lịch sử và số liệu tổng quan sau khi thay đổi liên hệ, hành khách, số lượng hoặc giá. Khi sửa hai hành khách trùng tên, giữ đúng định danh từng người.
- [x] Đổi chuyến thành công cập nhật đúng số chỗ ở cả hai chuyến. Khi chuyến đích thiếu chỗ hoặc giao dịch thất bại, đối chiếu đơn, lịch sử và sức chứa cả hai chuyến.
- [x] Thử khách gửi và rút yêu cầu, nhân viên xử lý yêu cầu, người không có quyền truy cập và hai thao tác cạnh tranh. Đối chiếu trạng thái cuối, sự kiện và thông báo, không lộ dữ liệu nội bộ.

## Kết quả kiểm tra

Sau khi tách dịch vụ thay đổi đơn, đánh giá và đồng bộ thanh toán, 60/60 ca HTTP thuộc 8 bộ test đạt. Thêm 24/24 ca về hành khách, liên hệ, giá, số lượng, lịch sử và tổng quan đạt. Đã sửa hai giả định test cũ trước khi tách code. Lần lưu lại cùng người phải gửi ID đã đọc, còn chuyến đã sang ngày khởi hành tại Việt Nam có trạng thái in_progress. Typecheck Booking đạt.
