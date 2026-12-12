# 09: Chống trùng phiếu tư vấn công khai

**What to build:** Khách gửi yêu cầu tư vấn từ form Liên hệ hoặc từ lịch khởi hành có thể thử lại cùng yêu cầu khi mất phản hồi mà không tạo thêm phiếu hoặc phải chờ nhầm 5 phút. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [08. Chống trùng phiếu tư vấn trên dashboard](08-phieu-tu-van-dashboard.md)

**Status:** resolved

- [x] Áp dụng cơ chế của 08 cho cả phiếu thông thường và phiếu có chuyến, ngày đi và số khách. Khóa công khai ngẫu nhiên khó đoán, gắn với nghiệp vụ và đối chiếu nội dung. IP chỉ dùng để giới hạn lượt gọi.
- [x] Giữ giới hạn chống spam chung. Trước khi áp dụng thời gian chờ 5 phút theo IP cho phiếu mới, kiểm tra yêu cầu dùng lại khóa. Trong 24 giờ, trả kết quả đã lưu nếu khớp, thông báo nếu đang xử lý và trả 409 khi cùng khóa khác nội dung.
- [x] Nếu chắc chắn chưa lưu, giải phóng thời gian chờ của đúng lần gửi bị từ chối. Khi chuyến không còn khả dụng, khách được chọn lại và gửi yêu cầu mới ngay. Khi chưa rõ kết quả, cho thử lại cùng khóa. Sau khi lưu thành công, phiếu mới vẫn chịu giới hạn 5 phút.
- [x] Mất kết nối, hết thời gian chờ hoặc lỗi dịch vụ tạm thời chỉ tự thử lại một lần. Giữ dữ liệu trên form đang mở khi vẫn lỗi. Tải lại cùng tab có thể dùng lại khóa mà không lưu thông tin liên hệ hay nội dung phiếu trong sessionStorage. Xóa khóa khi thành công, hết hạn hoặc chủ động bắt đầu yêu cầu mới.
- [x] Kiểm thử qua HTTP, Redis và PostgreSQL các trường hợp chưa lưu, đã lưu nhưng mất phản hồi, đang xử lý, cùng khóa khác dữ liệu và gửi mới trong 5 phút. Đối chiếu số phiếu trên dashboard và thông báo ở cả hai luồng công khai.
