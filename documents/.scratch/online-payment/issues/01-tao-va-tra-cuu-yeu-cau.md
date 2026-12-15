# 01: Tạo và tra cứu yêu cầu thanh toán

**What to build:** Dịch vụ nội bộ tạo yêu cầu qua gRPC và lấy thông tin chuyển khoản từ Payment khi Booking và SePay chưa hoạt động. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Chạy local mặc định ở chế độ `mock`. Tạo yêu cầu qua `payment.v1` với mã tham chiếu, mã khoản cần thu, khóa chống trùng, số tiền VND và nội dung. Nhà cung cấp giả lập trả dữ liệu qua cùng giao diện dành cho SePay mà không gọi mạng bên ngoài.
- [x] Kết quả có đủ các trường trong bảng contract của spec, gồm định danh, mã thanh toán, số tiền, trạng thái `PENDING`, thời hạn và thông tin chuyển khoản giả lập.
- [x] Thời hạn mặc định là 15 phút kể từ lúc tạo. Khi bên gọi chọn 20 phút, thời điểm hết hạn phản ánh đúng lựa chọn.
- [x] Tạo tiền cọc 3 triệu và phần còn lại 7 triệu cho cùng đơn với hai `collectionId`. Tra cứu được từng yêu cầu với mã riêng và cùng tài khoản nhận.
- [x] Kiểm thử qua gRPC với PostgreSQL riêng của Payment. Sau khi khởi động lại, tra cứu theo `paymentId` trả đúng dữ liệu đã lưu.
