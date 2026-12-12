# 08: Chống trùng phiếu tư vấn trên dashboard

**What to build:** Nhân viên nhận lại đúng phiếu tư vấn sau khi mất phản hồi. Từ luồng này, các biểu mẫu tạo mới có thể dùng chung cơ chế giữ khóa trong tab, chuyển khóa qua Next và BFF và kiểm tra theo người dùng, nghiệp vụ và nội dung. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Nhận diện một thao tác tạo phiếu bằng khóa riêng, giữ nguyên khóa qua HTTP và gRPC, tách biệt với mã theo dõi log. Chỉ trả kết quả cũ sau khi kiểm tra quyền theo phiên, đúng người dùng và đúng nghiệp vụ.
- [x] Booking lưu khóa, kết quả và phiếu trong cùng giao dịch PostgreSQL. Hủy giao dịch không để lại kết quả thành công. Hai yêu cầu đồng thời cùng phạm vi, khóa và nội dung chỉ tạo một phiếu. Trong khi xử lý, thông báo đang xử lý.
- [x] Trong 24 giờ, cùng khóa và nội dung trả kết quả đã lưu. Cùng khóa khác nội dung trả 409. Khóa hết hạn hoặc thao tác độc lập có khóa mới được xử lý như yêu cầu mới.
- [x] Khi mất phản hồi, hết thời gian chờ hoặc lỗi dịch vụ tạm thời, chỉ một tầng tự thử lại tối đa một lần với cùng khóa và dữ liệu. Nếu vẫn lỗi, giữ biểu mẫu và khóa cho lần thử thủ công.
- [x] Khi chưa rõ kết quả, chỉ giữ khóa của thao tác trong sessionStorage, không lưu dữ liệu biểu mẫu hoặc thông tin cá nhân. Tải lại cùng tab rồi nhập lại cùng nội dung vẫn dùng được khóa cũ.
- [x] Xóa khóa trong trình duyệt khi thành công, hết hạn, bắt đầu yêu cầu mới, đăng xuất hoặc đổi tài khoản. Khi chủ động tạo yêu cầu khác, dùng khóa mới. Việc xóa khóa trên trình duyệt không làm mất bảo vệ 24 giờ trên máy chủ.
- [x] Kiểm thử HTTP với hai người dùng và phiên không còn quyền. Mô phỏng mất phản hồi sau khi lưu, hai lượt gửi đồng thời và hủy giao dịch PostgreSQL. Kiểm tra trên giao diện sau khi tải lại tab, đổi tài khoản và gửi lại thủ công.
