# 09: Top 5 hành trình

**What to build:** Người quản lý so sánh tối đa năm hành trình đứng đầu theo thực thu, số đơn đã xác nhận hoặc số yêu cầu tư vấn trong kỳ. [Spec Tổng quan](../../../specs/dashboard-overview.md)

**Blocked by:** [01. Bộ lọc thời gian và KPI đặt tour](01-bo-loc-va-kpi-dat-tour.md), [03. Thống kê thực thu](03-thuc-thu.md), [06. Thống kê yêu cầu tư vấn](06-yeu-cau-tu-van.md)

**Status:** resolved

- [x] Đổi kỳ hoặc tiêu chí cập nhật thứ tự giảm dần theo giá trị tương ứng. Mỗi hàng hiển thị ảnh đại diện, tên hành trình, giá trị đúng đơn vị và thanh ngang thể hiện tương quan.
- [x] Xếp hạng thực thu theo ngày thu và hoàn thành công, đơn xác nhận theo ngày tạo đơn, tư vấn theo ngày tiếp nhận. Với cùng một hành trình, đối chiếu cả ba giá trị với dữ liệu nguồn dùng cho các khối tương ứng.
- [x] Kiểm tra với ít nhất 6 hành trình có giá trị khác nhau và thứ hạng thay đổi giữa các tiêu chí. Chỉ hiện 5 hành trình đứng đầu. Khi ít hơn 5, chỉ hiển thị các hành trình có dữ liệu. Khi không có kết quả, hiển thị trạng thái trống.
- [x] Yêu cầu quyền xem Hành trình cùng quyền xem từng chỉ số. Người chỉ có quyền Hành trình và tư vấn chỉ xếp hạng được theo yêu cầu tư vấn. Thiếu quyền tài chính thì không hiện tiền. Thiếu quyền Hành trình hoặc không có tiêu chí hợp lệ thì ẩn khối.
- [x] Hiển thị nhãn **Dữ liệu mẫu** khi áp dụng. Chỉ mở chi tiết khi xác định đúng hành trình thực và người dùng có quyền. Không dẫn từ hành trình mẫu sang bản ghi thực không liên quan.
- [x] Khi đủ chiều rộng, bảng đứng bên trái thống kê tư vấn. Khi một trong hai khối bị ẩn, khối còn lại sử dụng chiều rộng khả dụng.
- [x] Nghiệm thu trên trang Tổng quan bằng tiếng Việt và tiếng Anh, ở chế độ sáng và tối trên desktop, tablet và mobile. Dùng thành phần chung của dashboard và giữ nguyên backend.
