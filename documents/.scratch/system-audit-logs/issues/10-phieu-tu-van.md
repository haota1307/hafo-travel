# 10: Phiếu tư vấn

**What to build:** Nhân viên theo dõi được phiếu tư vấn từ lúc gửi qua website hoặc tạo trên dashboard đến khi chỉnh sửa, phân công, chuyển trạng thái hoặc xóa. Đây là luồng đầu tiên của Booking gửi nhật ký qua Kafka. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 01, 02

**Status:** resolved

- [x] Phiếu công khai chưa xác thực ghi khách chưa đăng nhập, không tạo tài khoản giả. Phiếu do nhân viên tạo ghi danh tính được BFF xác thực. Phát lại yêu cầu tạo cùng khóa chỉ có một mục.
- [x] Thử sửa thông tin, đổi người phụ trách, cập nhật trạng thái và xóa phiếu đơn lẻ hoặc hàng loạt theo các thao tác hiện có. Mỗi phiếu thực sự đổi có một mục riêng với cùng mã xử lý của lần thao tác. Không gán người phụ trách làm người sửa.
- [x] Booking lưu mục chờ cùng thay đổi trong PostgreSQL. Lỗi ghi mục chờ hoàn tác thay đổi. Khi Kafka gián đoạn, dữ liệu đã lưu vẫn tra được và nhật ký xuất hiện một lần sau phục hồi. Chỉ xóa mục chờ khi Audit xác nhận.
- [x] Qua BFF và dashboard VI/EN, tìm theo mã phiếu hoặc mã xử lý để kiểm tra tác nhân, trường thay đổi và trạng thái. Không đưa thông tin liên hệ hoặc lời nhắn của khách vào sự kiện.
