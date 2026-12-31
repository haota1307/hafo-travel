# 12: Đặt từng chuyến từ giỏ

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách chọn một chuyến trong giỏ để đi tiếp vào bước nhập thông tin đặt tour. Giữ đúng lịch và số khách theo nhóm khi khách cần đăng nhập và gộp giỏ.

**Blocked by:** [10. Gộp giỏ khi đăng nhập](10-cart-merge.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 19, 20, 23, 24, 26, 34 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 10, 11, 12, 13, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Từ giỏ có nhiều chuyến, khách chọn một dòng và thấy đúng hành trình, lịch, số người lớn, trẻ em và em bé ở bước đặt. Các dòng khác không bị thay đổi.
- [x] Khách chưa đăng nhập quay lại đúng lựa chọn sau đăng nhập. Nếu trùng lịch khi gộp, thông báo số khách của tài khoản được giữ và cho khách kiểm tra, sửa trước khi tiếp tục.
- [x] Kiểm tra lại chuyến, giá và chỗ trước khi đi tiếp. Giá thay đổi cần xác nhận lại. Thiếu chỗ, lịch không hợp lệ hoặc lỗi kiểm tra thì giữ giỏ và hướng dẫn khách chọn lại hoặc thử lại.
- [x] Chỉ mở trang đặt tour hoặc quay lại giữa chừng không xóa dòng giỏ hay tạo đơn. Khi dịch vụ AI dừng, khách vẫn thêm chuyến từ trang hành trình, xem giỏ và đi đặt được.
- [x] Kiểm thử client theo luồng chọn chuyến qua đăng nhập và kiểm tra kết quả Booking với dữ liệu thử cho cả trường hợp trùng, không trùng và gián đoạn AI. Không thu tiền thật.
