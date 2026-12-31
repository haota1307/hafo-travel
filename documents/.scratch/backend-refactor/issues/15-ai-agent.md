# 15: AI Agent

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Khách trò chuyện, tìm tour và kiểm tra lựa chọn trong giỏ hàng. Trợ lý vẫn dùng đúng dữ liệu công khai, tài liệu được phép truy xuất và ngữ cảnh của người đang hỏi.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] So sánh câu hỏi tiếng Việt và tiếng Anh, câu hỏi nối tiếp và yêu cầu đổi sở thích. Tách quy tắc nhận diện ý định khỏi phần điều phối hội thoại, giữ giới hạn ngữ cảnh và phạm vi dữ liệu từng người dùng.
- [x] Với nhà cung cấp mô phỏng, đối chiếu dữ liệu gửi ra khi câu hỏi có email, số điện thoại, ngày hoặc mã đơn. Kiểm tra giữ nguyên cách che thông tin liên hệ và không làm biến dạng các chuỗi khác.
- [x] Thử truy xuất tài liệu đang bật, đã tắt, khác ngôn ngữ hoặc đã cập nhật. Kết quả xem trước và tư vấn vẫn dùng đúng nguồn, không đưa bản nháp vào câu trả lời.
- [x] Qua BFF, kiểm tra công cụ tìm tour, giá và số chỗ. Yêu cầu thêm bằng lời chỉ tạo thẻ gợi ý. Đọc lại giỏ trước và sau thao tác xác nhận để kiểm tra đúng thời điểm thay đổi.
- [x] Đối chiếu quyền, giới hạn gọi và phản hồi khi hết ngân sách hoặc nhà cung cấp lỗi. Kiểm tra dữ liệu và hành động thực tế, cho phép cách diễn đạt của mô hình thay đổi.

## Kết quả kiểm tra

25/25 ca HTTP trợ lý với nhà cung cấp mô phỏng, dùng Booking gRPC và PostgreSQL để xác minh giỏ hàng trước và sau xác nhận. Ba ca hồi quy chạy trên cả bản trước và sau khi tách nhận diện sở thích, che thông tin liên hệ và kiểm tra xác nhận. Hai ca đọc tài liệu liên quan chạy lại sau khi chỉnh SQL cũng đạt. Đã sửa kiểu Response và dữ liệu trả về trong fixture, typecheck BFF đạt.
