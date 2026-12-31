# 06: Hỏi về chuyến đang xem

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách hỏi “chuyến này” ngay trên trang hành trình để kiểm tra chỗ và tổng tạm tính. Trợ lý gọi Booking theo lựa chọn hiện tại và trình bày kết quả trên thẻ chuyến.

**Blocked by:** [01. Chat vãng lai VI/EN](01-guest-chat.md), [02. Kiểm tra chỗ và giá trên trang tour](02-departure-quote.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 3, 9, 10, 11, 12, 13, 15 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 2, 6, 7, 8 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Sau khi khách đổi lịch hoặc số người rồi gửi câu hỏi, kết quả theo lựa chọn mới. Nếu chỉ biết ngày có nhiều chuyến thì hỏi khách chọn chuyến cụ thể. Khi đã chọn đúng lịch thì không hỏi lại.
- [x] Khi chưa rõ nhóm khách, trợ lý hỏi phần còn thiếu. Nếu khách cho biết tuổi, áp dụng chính sách độ tuổi của hành trình vào ngày đi. Nếu thiếu mốc phân nhóm, hỏi khách thay vì tự đặt mốc.
- [x] Thẻ đủ điều kiện hiển thị hành trình, ngày và thông tin phân biệt chuyến, số người và đơn giá từng nhóm có khách, tổng tạm tính bằng VND từ Booking.
- [x] Giá 0, thiếu giá, thiếu chỗ, thiếu người lớn, đoàn trên 10 người và chuyến khởi hành hôm nay có kết quả nhất quán với trang tour. Khi thiếu chỗ, thông báo số chỗ thực còn lại.
- [x] Khi dữ liệu mới khác tin nhắn trước, dùng dữ liệu vừa kiểm tra. Khi tra cứu lỗi, không lấy giá hoặc chỗ cũ để xác nhận. Yêu cầu trong tin nhắn không làm thay đổi giỏ, đơn hoặc số chỗ.
- [x] Kiểm thử qua BFF với OpenAI mô phỏng và trên client với hai chuyến trùng ngày, lựa chọn vừa đổi, khách sát mốc tuổi và trường hợp em bé miễn phí vẫn cần một chỗ.
