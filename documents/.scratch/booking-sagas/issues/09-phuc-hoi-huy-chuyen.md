# 09: Phục hồi hủy chuyến và xử lý giao dịch phát sinh

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Người điều hành tiếp tục xử lý đúng đơn gặp lỗi trong một lần hủy chuyến. Khách khác vẫn nhận được thông báo và giao dịch đến trong lúc hủy được đối soát đúng.

**Blocked by:** 06, 08

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 11, 15, 16, 18, 38, 39 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 13, 15, 17, 24, 28 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Với chuyến có 100 đơn, gây lỗi đồng bộ một đơn. Các đơn khác vẫn tiến triển, chuyến luôn đóng bán và lần chạy cha cho biết phần còn thiếu.
- [x] Cho worker dừng rồi chạy lại. Chỉ phần chưa xong được tiếp tục. Sau tối đa 10 lần đồng bộ an toàn tính cả lần đầu, việc còn lỗi được giữ để can thiệp. Đơn đã xong không tạo trùng công việc hoặc thư.
- [x] Dùng webhook và Kafka để đưa kết quả chuyển khoản vào lúc hủy chuyến. Kiểm tra lại hiệu lực trước khi xác nhận. Đơn trên chuyến đã hủy không được xác nhận mới. Phát lại không ghi thu, gỡ liên kết hay báo trùng.
- [x] Cho cùng một đơn chuyển sang chuyến khác rồi hủy chuyến mới. Qua BFF tra được hai lần hủy, từng Saga con và tiến độ quyền lợi tương ứng. Kết quả cũ không đóng nhầm việc mới.
- [x] Khi Notification dừng, phần nghiệp vụ đã lưu yêu cầu gửi vẫn hoàn tất. Sau phục hồi, đúng người nhận thông báo một lần cho mỗi sự kiện.
