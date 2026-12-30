# 08: Hủy chuyến hàng loạt bằng Saga

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Người điều hành xác nhận hủy chuyến một lần. DepartureCancellationSaga đóng bán, xử lý riêng từng đơn bị ảnh hưởng và phân biệt tiến độ hệ thống với quyền lợi khách còn chờ giải quyết.

**Blocked by:** 04, 07

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 14, 15, 17, 18, 39 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 14, 16, 30 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Qua BFF, thay đổi danh sách đơn sau khi xem trước buộc người điều hành xem lại. Hủy và khởi hành cạnh tranh không thể cùng thành công.
- [x] Khi xác nhận hợp lệ, chuyến đóng bán vĩnh viễn và có một Saga con cho mỗi đơn bị ảnh hưởng của lần hủy. Gửi lại cùng yêu cầu không tạo thêm công việc.
- [x] Đơn giữ chỗ chưa thu tiền được hủy và trả chỗ. Đơn đã xác nhận hoặc đã trả tiền vẫn được theo dõi để khách chọn đổi chuyến hoặc nhận lại tiền. Xử lý yêu cầu đang mở theo quy tắc điều hành hiện có.
- [x] Thay thế phần đồng bộ hủy chuyến cũ bằng Saga. Mỗi đơn đồng bộ yêu cầu thu, lưu công việc và yêu cầu thông báo đúng người. Giới hạn xử lý theo chuyến được áp dụng.
- [x] Sau khi các đơn hoàn tất phần hệ thống, Saga cha kết thúc dù khách chưa quyết định. Đọc lại tiến độ điều hành vẫn thấy khoản chờ hoàn hoặc giao dịch cần đối soát cho tới khi thực sự xử lý xong.
