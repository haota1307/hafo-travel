# 19: Nghiệm thu Nhật ký hệ thống trên toàn luồng

**What to build:** Người có quyền tra cứu nhất quán dữ liệu cũ và mới từ Identity, Booking, Payment và Media trên cùng dashboard, kể cả sau chuyển đổi và gián đoạn. Đối chiếu đầy đủ 17 tiêu chí của spec. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 03, 04, 05, 06, 07, 08, 09, 11, 12, 14, 15, 18

**Status:** resolved

- [x] Dùng luồng BFF và dashboard VI/EN làm kiểm chứng chính, dùng gRPC hiện có cho nghiệp vụ nội bộ. Xen kẽ chín hành động cũ với dữ liệu từ cả bốn nguồn. Kiểm tra quyền trang và API độc lập, danh sách, chi tiết trước và sau.
- [x] Kết hợp ngày, hành động, phân hệ, bốn loại tác nhân và Chưa phân loại với tìm theo tên, mã đối tượng, mã đơn hoặc mã xử lý. Đối chiếu số lượng và sắp xếp qua nhiều trang. Loại trừ cả bản nháp trang nội dung và hành trình vẫn thấy các lần đăng.
- [x] Chuyển tiếp mục cũ đang chờ đúng mã, giữ tên và mã tác nhân cũ, không suy lại loại theo vai trò hiện tại. Giữ lịch sử riêng từng đơn và không nhập lại dữ liệu trước chuyển đổi.
- [x] Đối chiếu thao tác nhiều đối tượng, phát lại cùng yêu cầu và các thay đổi tự động khi API báo lỗi. Việc đọc nhật ký, nhận xác nhận, gửi thư tại Notification và làm mới phiên không sinh mục lặp.
- [x] Kiểm chứng trên cả bốn nguồn với Kafka, MongoDB và PostgreSQL. Thử hoàn tác khi ghi mục chờ lỗi, Kafka tắt hoặc gián đoạn, Audit dừng quá thời hạn lưu và mất xác nhận. Sự kiện không bị mất hoặc nhân đôi, xác nhận sai nguồn hoặc mã không xóa mục chờ.
- [x] Kiểm tra cảnh báo sau 10 lần thất bại và khả năng tiếp tục xử lý sau khi từ chối sự kiện lỗi. Dùng dữ liệu giả dễ nhận diện để kiểm tra mục chờ, thông điệp nhật ký, bản ghi Audit và API đều không lộ dữ liệu bị loại trừ.
- [x] Ghi kết quả đối chiếu từng tiêu chí, hướng dẫn kiểm chứng chuyển đổi và phục hồi, nêu rõ trường hợp chưa chạy nếu có. Dừng các tiến trình đã bật và dọn dữ liệu thử riêng.
