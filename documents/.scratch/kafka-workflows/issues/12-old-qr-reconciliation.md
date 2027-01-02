# 12: Đối soát giao dịch từ QR cũ

**What to build:** Nhân viên đối soát nhìn thấy khoản chuyển theo QR đã lưu, ngay cả khi đơn đang thay đổi.

**Blocked by:** 10

**Status:** resolved

**Type:** enhancement

**Spec:** [Kafka Workflows](../../../specs/kafka-workflows.md#tiêu-chí-nghiệm-thu) · Tiêu chí 16 theo thứ tự từ trên xuống.

## Tiêu chí nghiệm thu

- [x] Giả lập khách chuyển 5 triệu đồng sau khi tổng tiền giảm còn 4 triệu đồng. Giao dịch thực nhận được lưu một lần dù webhook và truy vấn lịch sử cùng phát hiện.
- [x] Kiểm tra trạng thái mới nhất của đơn. Sai số tiền hoặc điều kiện thanh toán thì đưa vào màn hình đối soát, không tự xác nhận đơn hay hoàn tiền.
- [x] Kiểm thử tiền đến trước và sau xác nhận điều chỉnh. Phát lại sự kiện không ghi nhận trùng. Giao dịch hợp lệ vẫn đi theo luồng hiện có.
