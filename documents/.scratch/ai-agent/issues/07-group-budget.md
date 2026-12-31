# 07: So sánh theo ngân sách cả đoàn

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách đưa ngân sách cả đoàn để so sánh những chuyến phù hợp. Khi một chuyến thiếu chỗ, trợ lý tìm lựa chọn khác có thể đáp ứng số người và ngân sách đã nêu.

**Blocked by:** [03. Tìm tour bằng hội thoại](03-tour-search.md), [06. Hỏi về chuyến đang xem](06-selected-departure.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 4, 5, 6, 11, 14 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 3, 6, 7, 19 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Nếu chưa biết ngân sách theo người hay theo đoàn, hỏi rõ trước khi so sánh. Nếu chưa đủ dữ liệu để tính cho đoàn, chỉ hỏi thêm những thông tin cần thiết.
- [x] Đối chiếu tổng tạm tính và số chỗ của từng lịch với đoàn thực tế, kể cả em bé. Không kết luận chuyến vừa ngân sách chỉ dựa vào giá người lớn thấp nhất.
- [x] Với ngân sách cả đoàn 3.000.000 đồng, chuyến đủ chỗ có tổng 3.000.000 đồng đáp ứng ngân sách. Chuyến chỉ có hai chỗ cho ba khách hoặc thiếu giá của nhóm có người đi không được giới thiệu là đáp ứng.
- [x] Khi có chuyến khác phù hợp, khách nhận tối đa ba gợi ý trong lượt, mở được đúng hành trình và nhận biết lịch tương ứng. Nếu không tìm được hoặc không xác minh được, nêu rõ giới hạn và hướng khách sang Liên hệ.
- [x] Kiểm thử qua API trợ lý với dữ liệu thử có nhiều lịch, chỗ và giá khác nhau, bao gồm trường hợp công cụ dừng giữa lượt. Client chỉ hiển thị các kết luận đã có căn cứ.
