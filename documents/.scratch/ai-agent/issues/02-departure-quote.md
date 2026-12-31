# 02: Kiểm tra chỗ và giá trên trang tour

**Spec:** [Trợ lý AI tư vấn tour và giỏ hàng](../../../specs/ai-agent.md)

**What to build:** Khách chọn lịch và số người trên trang hành trình để xem số chỗ còn lại, đơn giá từng nhóm và tổng tạm tính bằng VND do Booking kiểm tra. Dùng kết quả này cho cả tư vấn và giỏ hàng về sau.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/ai-agent.md#nhu-cầu-người-dùng) số 9, 10, 11, 12, 13, 15 và [tiêu chí nghiệm thu](../../../specs/ai-agent.md#tiêu-chí-nghiệm-thu) số 6, 7 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Hai chuyến cùng ngày trả được hai kết quả riêng theo đúng lịch khách chọn. Chỉ kiểm tra chuyến của hành trình công khai đúng ngôn ngữ. Chuyến đã qua, đóng, bị gỡ hoặc chưa xác minh được chỗ không được báo là có thể đặt.
- [x] Với hai người lớn giá 1.500.000 đồng mỗi người và một em bé miễn phí, còn ba chỗ thì tổng là 3.000.000 đồng. Còn hai chỗ thì báo thiếu chỗ cho đoàn.
- [x] Khi thiếu giá em bé và đoàn có em bé, hiển thị “Liên hệ báo giá”. Nếu không có em bé, vẫn tính được tổng theo các nhóm còn lại.
- [x] Thiếu người lớn thì yêu cầu điều chỉnh. Đoàn 10 người có người lớn được xét theo chỗ và giá. Đoàn 11 người hoặc khởi hành hôm nay theo giờ Việt Nam được hướng sang Liên hệ.
- [x] Kiểm thử qua BFF và Booking với dữ liệu thử, đối chiếu kết quả hiển thị trên trang tour. Đọc lại sau nhiều lần kiểm tra cho thấy số chỗ không giảm và không phát sinh đơn.
