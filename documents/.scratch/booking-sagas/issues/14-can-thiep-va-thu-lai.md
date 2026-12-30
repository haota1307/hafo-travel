# 14: Can thiệp và thử lại Saga thủ công

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Quản trị viên được cấp quyền có thể kiểm tra kết quả thực tế, thử lại một bước an toàn hoặc xác nhận kết quả đã kiểm chứng mà không lặp các tác động trước đó.

**Blocked by:** 13

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 32, 33, 34, 35 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 28, 29, 31, 37, 38, 39 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Kiểm tra trên giao diện và BFF với từng quyền. SAGA_READ chỉ cho xem. SAGA_RETRY cho thử lại đúng bước đồng bộ an toàn hoặc bước bù lỗi. SAGA_RESOLVE cho tra cứu và xác nhận kết quả đã kiểm chứng. Vẫn kiểm tra quyền nghiệp vụ liên quan.
- [x] Khi hết lượt thử tự động, giữ bước cần xử lý. Thử lại thủ công tiếp tục đúng bước với khóa chống trùng cũ, không lặp bước đã thành công. Kết quả tương đương trên PostgreSQL và MongoDB.
- [x] Khi chưa rõ kết quả tài chính, kiểm tra tại service sở hữu dữ liệu. Chỉ sau khi xác minh mới cho xác nhận kết quả thực tế để tiếp tục hoặc bù theo quy tắc. Không cho sửa trực tiếp, bỏ bước, ép toàn bộ thành công hoặc tạo lại giao dịch chưa rõ kết quả.
- [x] Từ chối can thiệp thiếu lý do, sai bước hoặc phiên bản cũ. Hai quản trị viên cùng thao tác chỉ áp dụng được một quyết định. Người còn lại thấy tiến độ mới.
- [x] Tra lại lịch sử Saga và Nhật ký hệ thống thấy đúng người theo phiên xác thực, thời điểm, bước, chiều thực hiện hoặc bù, thao tác, lý do và kết quả.
