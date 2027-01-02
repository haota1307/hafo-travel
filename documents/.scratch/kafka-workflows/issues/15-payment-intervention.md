# 15: Can thiệp và hoàn tất chuyển đổi Payment

**What to build:** Nhân viên khôi phục được đúng khoản thu gặp sự cố trên màn hình đơn, thanh toán và Saga. Khách chỉ thấy hướng dẫn cần thiết.

**Blocked by:** 11, 12, 14

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 2, 19, 20 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Phân biệt pending, synced, failed và requires_intervention với trạng thái thanh toán của đơn. Chỉ hiện thông tin đồng bộ khi chờ hoặc gặp lỗi, ẩn cảnh báo khi phục hồi.
- [x] Khi hết lượt thử hoặc không xác minh được kết quả tài chính, cảnh báo đúng người có quyền và dùng DLQ khi phù hợp. Không cảnh báo sự cố cho lượt thử bình thường.
- [x] Kiểm thử giao diện và API với quyền xem, thử lại và xác minh riêng. Giữ kiểm tra quyền nghiệp vụ. Chỉ thử lại bước an toàn, không ép thành công, không lộ lỗi nội bộ cho khách.
- [x] Khôi phục các revision cũ đang chờ theo đúng thứ tự. Xác nhận không còn bên gọi trước khi bỏ booking_payment_revisions và syncRevisions(). Không thực hiện cùng lệnh qua hai đường.
