# 11: Đóng và cập nhật khoản thu

**What to build:** Đồng bộ các thay đổi ngoài bước Saga để khách không tiếp tục thanh toán theo yêu cầu đã đóng.

**Blocked by:** 10

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 18 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Khi khách yêu cầu hủy, đóng yêu cầu thanh toán theo quy tắc hiện tại. Kiểm thử riêng việc hủy đơn và hết hạn giữ chỗ ngoài Saga.
- [x] Sau thay đổi hoàn tiền, Payment nhận đúng điều chỉnh cho phần còn phải thu. Khởi tạo hoàn tiền vẫn qua gRPC.
- [x] Kết quả đến muộn hoặc phát lại không mở lại đơn đã hủy hay hết hạn. Cùng một thay đổi chỉ có một bên điều phối.
