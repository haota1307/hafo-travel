# 04: Yêu cầu tư vấn

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Khách gửi yêu cầu tư vấn có hoặc không kèm chuyến đã chọn. Nhân viên có thể phân công, cập nhật trạng thái và hẹn liên hệ mà vẫn giữ nguyên dữ liệu khách đã cung cấp.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Đặt tên cho điều kiện chọn chuyến hợp lệ và tách việc xác định thay đổi cần lưu khỏi truy vấn cập nhật, giữ thứ tự báo lỗi.
- [x] Đối chiếu quy tắc về số điện thoại, email, số khách và thông tin chuyến ở HTTP và các bên gọi trực tiếp. Thử cả yêu cầu thiếu một phần lựa chọn chuyến và trường hợp có nhiều lỗi.
- [x] Tách điều kiện chọn chuyến khỏi kiểm tra ngày hẹn liên hệ. Đối chiếu ngày không tồn tại, năm 0000, bỏ qua trường ngày hẹn và chủ động xóa ngày hẹn trước khi gộp validator.
- [x] Gửi yêu cầu và đọc lại qua BFF. Kiểm tra thông tin người phụ trách, trạng thái, ngày hẹn, ghi chú và thông báo sau khi cập nhật.
- [x] Khi thiếu quyền hoặc chọn chuyến không hợp lệ, phản hồi và dữ liệu còn lại giống trước refactor. Kiểm tra luồng tạo đơn từ yêu cầu tư vấn vẫn liên kết đúng khách và chuyến.

## Kết quả kiểm tra

5 ca kiểm tra tiếp nhận và cập nhật tư vấn cùng 8 ca thông báo đều đạt. Các ca về lựa chọn chuyến chưa đủ dữ liệu dùng gRPC trực tiếp để kiểm tra thứ tự lỗi. Đã đối chiếu luồng tạo đơn từ tư vấn qua BFF sau khi sửa dữ liệu test để gửi lại đúng định danh hành khách. DTO đã bắt buộc ít nhất một người lớn nên bỏ phép cộng kiểm tra tổng bằng 0 tại BFF.
