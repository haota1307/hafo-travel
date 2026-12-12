# 06: Thống kê yêu cầu tư vấn

**What to build:** Nhân viên tư vấn chọn kỳ để xem tổng yêu cầu tiếp nhận, số lượng theo trạng thái và tỷ lệ đã tư vấn, đồng thời tiếp tục theo dõi công việc hôm nay. [Spec Tổng quan](../../../specs/dashboard-overview.md)

**Blocked by:** [01. Bộ lọc thời gian và KPI đặt tour](01-bo-loc-va-kpi-dat-tour.md)

**Status:** resolved

- [x] Đếm các yêu cầu theo ngày tiếp nhận. Tổng số bằng tổng ba trạng thái Chưa tư vấn, Đang tư vấn và Đã tư vấn. Phân công và lịch liên hệ lại không làm thay đổi nhóm trạng thái này.
- [x] Kiểm tra với 10 yêu cầu gồm 2 chưa tư vấn, 3 đang tư vấn và 5 đã tư vấn. Tỷ lệ đã tư vấn là 50%. Kỳ không có yêu cầu hiển thị trạng thái trống, không chia cho 0.
- [x] Đổi kỳ cập nhật số liệu thống kê và giữ nguyên dữ liệu thực của thẻ điều hành cùng bảng yêu cầu gần đây. Không hiển thị tỷ lệ chuyển đổi sang đơn đặt tour.
- [x] Khi chưa có API thống kê theo kỳ, dùng tập yêu cầu mẫu chung có nhãn **Dữ liệu mẫu**, giữ liên hệ với hành trình nếu có. Lỗi hoặc kết quả rỗng của truy vấn điều hành không được thay bằng dữ liệu mẫu.
- [x] Chỉ người có quyền xem yêu cầu tư vấn theo spec thấy khối. Khi có cả Top 5 hành trình và đủ chiều rộng, thống kê tư vấn nằm bên phải. Khi chỉ được xem tư vấn, khối sử dụng phần diện tích còn lại.
- [x] Nghiệm thu trên trang Tổng quan bằng tiếng Việt và tiếng Anh, ở chế độ sáng và tối trên desktop, tablet và mobile. Dùng thành phần chung của dashboard và giữ nguyên backend.
