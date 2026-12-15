# 13: Đồng bộ giao dịch theo yêu cầu

**What to build:** Người vận hành chạy lại đồng bộ SePay cho khoảng thời gian cần kiểm tra, kể cả trước khi kích hoạt tích hợp. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 12

**Status:** resolved

- [x] Qua API nội bộ của BFF, người có `payment.sync` chọn được khoảng thời gian cần đồng bộ. Người chỉ có quyền xem hoặc mở trang bị từ chối.
- [x] Chọn khoảng thời gian trước khi kích hoạt để tìm lại giao dịch cũ. Chỉ xử lý giao dịch thuộc khoảng thời gian và tài khoản đã chọn theo cấu hình.
- [x] Chạy lại cùng khoảng, khoảng giao nhau hoặc cùng lúc với đồng bộ tự động không làm mất tiến độ định kỳ, ghi trùng tiền hay phát thêm sự kiện nghiệp vụ. Xác minh qua tra cứu và Kafka.
