# 14: Chuyển các bước đóng khoản thu và bù trong Saga

**What to build:** Booking điều phối các bước điều chỉnh còn lại trong đặt tour, xử lý chuyển khoản, hủy chuyến và hoàn tiền qua cùng cơ chế chờ kết quả.

**Blocked by:** 13

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 3, 18, 19 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Kiểm thử đóng khoản thu khi kết thúc giữ chỗ, xử lý chuyển khoản không phù hợp và hủy chuyến nhiều đơn. Kết quả của một đơn không hoàn tất nhầm Saga con khác.
- [x] Bước chính và bước bù có điều chỉnh khoản thu sử dụng cùng quy tắc chống trùng. Không chuyển thao tác tạo QR, khởi tạo hoàn tiền hay truy vấn tức thời sang Kafka.
- [x] Gián đoạn trước hoặc sau khi Payment ghi nhận thay đổi vẫn tiếp tục đúng bước. Không lặp thao tác thành công, không nhân lượt thử giữa các tầng và không tự bù khi chưa rõ kết quả.
