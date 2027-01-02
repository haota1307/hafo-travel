# 16: Kiểm chứng toàn bộ Kafka Workflows

**What to build:** Xác nhận cả ba luồng hoạt động qua Kafka thực và có hướng dẫn phục hồi khi mất kết nối hoặc mất kết quả.

**Blocked by:** 04, 09, 15

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 1–20 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Chạy với broker, producer và consumer thực. Dùng nhà cung cấp bên ngoài giả lập cho email, embedding và giao dịch. Đối chiếu qua API và màn hình liên quan.
- [x] Ngắt broker rồi khôi phục, khởi động lại service trước và sau khi ghi nhận kết quả. Kiểm tra giao dịch bị hủy không phát sinh tác vụ và yêu cầu hợp lệ tiếp tục đúng hạn.
- [x] Kiểm thử giao trùng, sai thứ tự, DLQ và phát lại. Không phục hồi nguồn đã gỡ, gửi trùng thư, lặp khoản thu, chuyển chỗ hoặc bù hai lần.
- [x] Kiểm tra hồi quy đồng bộ thủ công, tra cứu giá và chỗ, tạo QR, khởi tạo hoàn tiền, cập nhật thời gian thực và quyền Dashboard.
- [x] Ghi bằng chứng theo đủ 20 tiêu chí trong spec, nêu phần chưa kiểm chứng nếu có. Cập nhật hướng dẫn cấu hình, theo dõi, xác minh kết quả và phát lại an toàn.

## Kết quả tích hợp

- [Email và kiến thức AI, tiêu chí 1–14](../../../kafka-workflows-delivery.md) và [điều chỉnh khoản thu, tiêu chí 15–20](../../../kafka-workflows-operations.md) ghi chi tiết cách kiểm tra và phục hồi.
- Kafka thật với topic riêng, PostgreSQL và MongoDB thử nghiệm. Mô phỏng nhà cung cấp bên ngoài. Hai bộ kiểm thử trợ lý và giao nhận qua broker có 49 ca đạt, bỏ qua benchmark tùy chọn. Kiểm tra quyền và hiển thị qua API và 56 ca kiểm thử client, chưa thao tác trên trình duyệt thật.
- Mô phỏng ngắt kết nối ứng dụng với broker trước lúc gửi và mất xác nhận sau lúc gửi. Khởi động lại consumer và kiểm tra kết quả. Broker dùng chung vẫn chạy. Trong giao dịch thử, hoàn tác bản ghi Outbox của tour không để lại tác vụ.
- Trên PostgreSQL riêng, migration chuyển đủ 6 yêu cầu chờ theo thứ tự của 2 đơn. Sau khi đánh dấu 2 yêu cầu đã đồng bộ, hạ phiên bản chỉ chuyển lại 4 yêu cầu chờ.
- Ba bộ kiểm thử Payment có 102 ca đạt, 2 ca bỏ qua và 1 ca lỗi do hủy phiếu trước khi có xác nhận gửi email. Sau khi sửa điều kiện chờ, chạy lại 6 ca liên quan đều đạt, gồm cả trường hợp hủy trước khi gửi. Không cộng hai lượt thành tổng số ca độc lập.
