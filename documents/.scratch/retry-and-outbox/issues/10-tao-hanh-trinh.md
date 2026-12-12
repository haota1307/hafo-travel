# 10: Chống trùng khi tạo hành trình

**What to build:** Nhân viên nhận lại đúng hành trình đã tạo khi mất phản hồi, tránh phát sinh bản sao có địa chỉ khác. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [08. Chống trùng phiếu tư vấn trên dashboard](08-phieu-tu-van-dashboard.md)

**Status:** resolved

- [x] Áp dụng cơ chế của 08 từ biểu mẫu tạo hành trình qua Next và BFF tới Booking. Kiểm tra quyền theo phiên và tách kết quả theo người dùng, nghiệp vụ và khóa.
- [x] Booking lưu khóa, kết quả và dữ liệu tạo mới trong cùng giao dịch PostgreSQL. Khi hủy giao dịch không có kết quả thành công. Hai lượt đồng thời cùng khóa và nội dung chỉ tạo một bản ghi nghiệp vụ.
- [x] Gửi lại cùng thao tác trả đúng mã và địa chỉ hành trình đã lưu, không tạo thêm bản nháp hay sinh thêm hậu tố cho địa chỉ. Hai lần chủ động tạo mới vẫn là hai thao tác riêng.
- [x] Trong 24 giờ, cùng khóa khác nội dung trả 409. Khi còn xử lý, thông báo đang xử lý. Khóa hết hạn được xử lý như yêu cầu mới.
- [x] Khi lỗi tạm thời hoặc mất phản hồi, tự thử lại tối đa một lần với cùng khóa và dữ liệu. Giữ biểu mẫu khi vẫn lỗi. Tải lại cùng tab chỉ giữ khóa chưa rõ kết quả, không lưu dữ liệu biểu mẫu. Xóa khóa khi thành công, hết hạn, tạo mới, đăng xuất hoặc đổi tài khoản.
- [x] Kiểm thử HTTP và giao dịch PostgreSQL khi mất phản hồi ngay sau khi lưu, gửi đồng thời, đổi dữ liệu và đổi quyền. Qua giao diện, thử gửi lại sau khi tải lại tab rồi đối chiếu mã và số lượng hành trình trong danh sách.
