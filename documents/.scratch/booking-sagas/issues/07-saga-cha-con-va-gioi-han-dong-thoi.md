# 07: Saga cha con và giới hạn xử lý đồng thời

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Người vận hành có thể theo dõi một quy trình gồm nhiều công việc độc lập. Thư viện dùng chung kiểm soát số việc chạy đồng thời và tiếp tục đúng việc sau gián đoạn trên cả PostgreSQL và MongoDB.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 15, 30, 38, 39 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 25, 26, 30, 31 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Qua giao diện công khai của thư viện, khởi tạo một lần chạy cha với nhiều lần chạy con theo cùng nhóm. Tra được quan hệ và tiến độ từng lần chạy. Gửi lại cùng thao tác không nhân đôi công việc.
- [x] Với hơn 50 việc đến hạn, mỗi lượt quét lấy tối đa 50, mặc định mỗi giây một lượt. Mỗi instance xử lý tối đa 10 Saga đồng thời, trong đó tối đa 5 Saga con thuộc cùng chuyến. Các việc còn lại tiếp tục khi có chỗ.
- [x] Kiểm tra nhiều nhóm cùng lúc. Thay đổi giới hạn cấu hình có hiệu lực mà không thay đổi hạn của từng việc. Thư viện dùng tham chiếu do bên gọi cung cấp, không phụ thuộc quy tắc đặt tour.
- [x] Một việc con gặp lỗi không cản các việc khác. Sau restart, cha vẫn nhận đúng kết quả từng con và không kết thúc nhầm khi còn việc bắt buộc chưa xong.
- [x] Chạy cùng bộ tình huống trên hai kho, kể cả hủy giao dịch khởi tạo, tranh quyền xử lý và nhận kết quả trùng từ worker cũ. Đối chiếu quan hệ, tiến độ và số tác động quan sát được.
