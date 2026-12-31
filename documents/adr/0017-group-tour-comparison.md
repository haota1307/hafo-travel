# Booking so sánh chuyến theo ngân sách cả đoàn

Khi AI Agent chỉ kiểm tra một số hành trình đầu tiên, khách có thể bỏ lỡ chuyến đủ chỗ và vừa ngân sách ở cuối danh sách. Với một yêu cầu từ AI Agent, Booking xét toàn bộ chuyến thỏa điều kiện, kiểm tra chỗ và tính tổng tạm tính theo cùng quy tắc dùng khi báo giá từng chuyến, rồi trả về tối đa ba lựa chọn.

Booking chịu trách nhiệm lọc và xếp hạng trước khi giới hạn kết quả. AI Agent làm rõ nhu cầu với khách và chỉ nới điều kiện sau khi khách đồng ý. Giá và chỗ vẫn được kiểm tra lại khi khách xác nhận theo [ADR 0015](0015-tour-assistant.md).
