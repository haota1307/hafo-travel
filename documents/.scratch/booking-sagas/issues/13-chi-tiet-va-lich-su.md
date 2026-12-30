# 13: Chi tiết Saga và lịch sử từng bước

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Quản trị viên mở đúng lần chạy từ danh sách hoặc đường dẫn trực tiếp, xem từng bước và xác định đơn nào đang cản trở một lần hủy chuyến.

**Blocked by:** 07, 12

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 29, 30, 34, 35 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 27, 31, 35, 37 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Chọn một dòng và truy cập trực tiếp cùng lần chạy đều mở DashboardSheet bên phải, hiển thị đúng nghiệp vụ, mã tham chiếu, trạng thái, thời điểm bắt đầu và tiến trình.
- [x] Hiển thị service liên quan, số lần thử, lỗi đã lọc, bước bù và lịch sử can thiệp. Phân biệt thành công, thất bại, đã bù và chờ xác minh. Truy được tín hiệu muộn hoặc mâu thuẫn mà không làm đổi tiến độ.
- [x] Với Saga cha, xem được tiến độ tổng hợp, từng Saga con và liên kết tới đúng đơn theo quyền. Phân biệt các lần hủy khác nhau liên quan cùng một đơn.
- [x] Kiểm tra trình duyệt và BFF với tài khoản thiếu quyền xem hoặc quyền nghiệp vụ. Không lộ dữ liệu bị hạn chế, chứng từ, nội dung lệnh thô hay thông tin cá nhân dư thừa trong phản hồi và lỗi.
- [x] Trên PostgreSQL và MongoDB, phục hồi cùng một lần chạy và đối chiếu lịch sử bước, số lần thử, tham chiếu cha con và kết quả cuối.
