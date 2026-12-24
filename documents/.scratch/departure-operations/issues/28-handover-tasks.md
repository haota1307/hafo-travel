# 28: Bàn giao công việc sau chuyến

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên bàn giao việc còn mở khi xác nhận kết chuyến và tiếp tục xử lý từng việc ở tab Công việc sau chuyến.

**Blocked by:** [26](./26-complete-departure.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 56, 61, 62, 63, 65 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 41, 42, 44, 45, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Nhập nhiều việc theo chuyến với loại, nội dung, người phụ trách, hạn, đơn và tiền nếu có. Cho đính kèm chứng từ. Thiếu người hoặc hạn thì chỉ rõ việc, không kết chuyến hoặc tạo việc dở dang.
- [x] Lưu cùng xác nhận kết chuyến, không chờ người nhận đồng ý. Kiểm tra qua BFF và tab chi tiết có đúng từng việc, số tiền theo loại, người và lịch sử.
- [x] Theo dõi Chờ xử lý, Đang xử lý, Đã hoàn thành, cảnh báo quá hạn riêng. Đổi người hoặc hạn cần lý do, hoàn tất cần kết quả. Giao việc không cấp quyền.
- [x] Bàn giao được khiếu nại dịch vụ, hành lý thất lạc khi khách an toàn, yêu cầu hóa đơn hoặc bồi thường. Khiếu nại và sự cố có thể đóng với kết quả mà không đòi tệp.
