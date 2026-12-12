# 12: Chống trùng khi tạo trang nội dung

**What to build:** Người biên tập nhận lại đúng Trang nội dung vừa tạo sau khi mất phản hồi và tiếp tục soạn Bản nháp trên trang đó. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [08. Chống trùng phiếu tư vấn trên dashboard](08-phieu-tu-van-dashboard.md)

**Status:** resolved

- [x] Áp dụng cơ chế của 08 từ biểu mẫu tạo trang nội dung qua Next và BFF tới Identity. Kiểm tra quyền theo phiên và tách kết quả theo người dùng, nghiệp vụ và khóa.
- [x] Identity lưu khóa, kết quả và dữ liệu tạo mới trong cùng giao dịch MongoDB. Khi hủy giao dịch không có kết quả thành công. Hai lượt đồng thời cùng khóa và nội dung chỉ tạo một bản ghi nghiệp vụ.
- [x] Gửi lại cùng thao tác trả đúng mã Trang nội dung và không tạo thêm trang hay ghi đè Bản nháp đã sửa. Hai thao tác tạo độc lập có thể dùng cùng tiêu đề theo quy tắc hiện có.
- [x] Trong 24 giờ, cùng khóa khác nội dung trả 409. Khi còn xử lý, thông báo đang xử lý. Khóa hết hạn được xử lý như yêu cầu mới.
- [x] Khi lỗi tạm thời hoặc mất phản hồi, tự thử lại tối đa một lần với cùng khóa và dữ liệu. Giữ biểu mẫu khi vẫn lỗi. Tải lại cùng tab chỉ giữ khóa chưa rõ kết quả, không lưu dữ liệu biểu mẫu. Xóa khóa khi thành công, hết hạn, tạo mới, đăng xuất hoặc đổi tài khoản.
- [x] Kiểm thử HTTP và giao dịch MongoDB khi mất phản hồi ngay sau khi lưu, gửi đồng thời, đổi dữ liệu và đổi quyền. Qua giao diện, thử gửi lại sau khi tải lại tab rồi đối chiếu mã và số lượng trang nội dung trong danh sách.
