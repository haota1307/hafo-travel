# 16: Yêu cầu thanh toán

**What to build:** Nhân viên đối soát tra được từng yêu cầu thanh toán khi tạo, hủy, hết hạn hoặc cấp lại cho cùng khoản cần thu. Payment ghi sự kiện nhật ký riêng và tiếp tục phát các sự kiện nghiệp vụ hiện có. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 01, 02

**Status:** resolved

- [x] Tạo, hủy và tra cứu yêu cầu qua gRPC hiện có của Payment, đọc nhật ký qua BFF và dashboard VI/EN. Tạo lại với cùng khóa chỉ ghi một lần. Mỗi yêu cầu thay thế có mã riêng.
- [x] Thử hết hạn do tác vụ nền và khi tra cứu. Chỉ chuyển trạng thái thực tế mới có mục hết hạn, ghi tác nhân hệ thống. Lần tra cứu sau không tạo thêm mục.
- [x] Lưu mục chờ cùng giao dịch PostgreSQL của Payment. Lỗi ghi mục chờ phải hoàn tác thay đổi. Tắt Kafka rồi bật lại vẫn nhận đúng một mục, nguồn chỉ xóa sau xác nhận của Audit.
- [x] Nhật ký chỉ dùng mã nội bộ, trạng thái và lý do chuẩn hóa cùng thông tin tác nhân và thời điểm. Không chứa số tiền, thông tin ngân hàng, mã chuyển khoản bên ngoài hoặc ghi chú tự do. Kiểm tra riêng các sự kiện thanh toán hiện có vẫn giữ nguyên contract.
