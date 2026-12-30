# 16: Hiển thị trạng thái Saga trên các trang nghiệp vụ

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Nhân viên nhận biết việc đang đồng bộ hoặc cần kiểm tra ngay tại màn hình nghiệp vụ. Khách biết nên chờ, thử lại hay liên hệ hỗ trợ.

**Blocked by:** 09, 10, 11, 13

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 10, 16, 18, 22, 36, 37 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 17, 20, 21, 35, 36, 37 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Trên trình duyệt, kiểm tra trang đơn đặt tour khi đồng bộ thanh toán, điều hành chuyến khi hủy hàng loạt, thanh toán khi xác minh giao dịch và hoàn tiền khi đồng bộ phiếu. Cảnh báo gắn đúng thao tác và hết hiển thị khi vấn đề được giải quyết.
- [x] Trên đơn đã đổi chuyến, hiển thị đúng khoản chênh lệch và ngăn thu theo giá cũ khi còn đồng bộ. Phân biệt tiến độ kỹ thuật của từng lần hủy với việc khách còn chờ giải quyết quyền lợi.
- [x] Người có quyền mở được đúng chi tiết từ trang liên quan. Người chỉ có quyền nghiệp vụ vẫn xem được thông tin thuộc phạm vi của mình nhưng không lấy được lịch sử kỹ thuật qua liên kết hay gọi trực tiếp API.
- [x] Trên trang khách, hiển thị hướng dẫn theo tình huống. Không để lộ tên Saga, lỗi nội bộ, nội dung bù trừ, chứng từ hoặc dữ liệu đơn của người khác.
