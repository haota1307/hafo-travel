# 12: Danh sách và thống kê Saga

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Quản trị viên tra cứu các lần chạy tại Quản lý Saga trong nhóm Quản trị, nhận biết những việc cần can thiệp trước và tìm theo mã người báo lỗi cung cấp.

**Blocked by:** 01

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 27, 28, 29, 40 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 31, 32, 34 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Truy cập /dashboard/sagas với SAGA_READ thấy bốn thẻ Đang xử lý, Đang chờ, Cần can thiệp và Hoàn thành. Người thiếu quyền không xem được menu, trang hoặc dữ liệu qua API.
- [x] Bảng dùng chung ưu tiên việc cần can thiệp, hiển thị nghiệp vụ, mã tham chiếu, bước hiện tại, trạng thái, số lần thử và thời điểm cập nhật. Chờ khách thanh toán không bị tính là sự cố.
- [x] Tìm theo mã Saga, đơn, chuyến hoặc thanh toán. Qua trình duyệt và BFF, kiểm tra lọc kết hợp nghiệp vụ, trạng thái, khoảng thời gian, phân trang và kết quả rỗng.
- [x] Đối chiếu cùng dữ liệu qua giao diện công khai của thư viện trên PostgreSQL và MongoDB. Bộ lọc, số lượng, trang kết quả và thống kê phải tương đương.
- [x] Với mặc định của Booking, dọn lịch sử và khóa khởi tạo sau 90 ngày từ khi kết thúc. Đổi được thời hạn qua cấu hình. Không xóa việc đang chạy, chờ can thiệp, dữ liệu tài chính hoặc nhật ký kiểm toán theo lịch này.
