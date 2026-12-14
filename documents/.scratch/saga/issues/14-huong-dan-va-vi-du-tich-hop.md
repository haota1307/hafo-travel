# 14: Hướng dẫn và ví dụ tích hợp

**What to build:** Lập trình viên có thể làm theo hướng dẫn để chạy quy trình giữ chỗ và thanh toán mô phỏng trên từng kho, sau đó tự khai báo quy trình khác mà không sửa bộ điều phối. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [02. Khởi tạo cùng giao dịch](02-khoi-tao-cung-giao-dich.md), [09. Xử lý tín hiệu bất thường](09-xu-ly-tin-hieu-bat-thuong.md), [12. Giữ phiên bản đang chạy](12-giu-phien-ban-dang-chay.md), [13. Theo dõi và dọn lịch sử](13-theo-doi-va-don-lich-su.md)

**Status:** resolved

- [x] Hướng dẫn bao gồm đăng ký module, chọn kho, mẫu tạo bảng PostgreSQL hoặc collection MongoDB cùng chỉ mục, cách bật và dừng worker, cách tạo Saga trong giao dịch và cách chạy kiểm thử.
- [x] Giải thích trách nhiệm của service về quyền, xác thực nguồn tín hiệu, phiên bản cũ, thời hạn, chống trùng phía nhận và cách xử lý kết quả chưa rõ. Có ví dụ tra tiến độ, xác nhận sau đối soát và thử lại bước bù.
- [x] Chạy cùng ví dụ qua `@common/saga` trên PostgreSQL và MongoDB thật. Mô phỏng giữ chỗ thành công, nhận tín hiệu thanh toán thành công hoặc bị từ chối và kiểm tra việc nhả chỗ đúng trường hợp.
- [x] Chạy lại với phản hồi bị mất, gián đoạn khi đang chờ và lỗi khi bù. Kiểm tra không thu tiền trùng, không nhả chỗ khi còn chờ đối soát và không lặp bước bù đã hoàn tất.
- [x] Ví dụ chạy độc lập với Kafka, cổng thanh toán và luồng đặt tour thật. Không bật worker, tạo dữ liệu Saga hay đổi contract trong ứng dụng hiện tại.
