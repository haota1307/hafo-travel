# 24: Thực thu theo kỳ

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Quản lý xem thẻ, tổng tiền đã thu, biểu đồ và so sánh kỳ trước từ các khoản thu thành công còn hiệu lực.

**Blocked by:** [17](./17-huy-phieu-thu-sai.md), [18](./18-ghep-giao-dich.md), [22](./22-huy-don-va-het-han-giu-cho.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Thay dữ liệu mẫu bằng chuyển khoản đã xác nhận và phiếu tiền mặt còn hiệu lực. Không cộng yêu cầu đang chờ, tiền chưa ghép hoặc chỉ đánh dấu đã xử lý. Hủy đơn chưa hoàn tiền không giảm thực thu.
- [x] Theo ADR 0011, dùng giờ ngân hàng ghi nhận hoặc thời điểm thực nhận tiền mặt theo giờ Việt Nam. Giao dịch lúc 23 giờ 59 phút ngày 31/12 ghép ngày 01/01 chỉ tăng thực thu tháng 12.
- [x] Hủy phiếu tháng 12 vào tháng 1 chỉ loại khoản sai khỏi tháng 12. Kiểm tra lại thẻ, biểu đồ, kỳ hiện tại và kỳ so sánh qua HTTP sau mỗi thay đổi.
- [x] Ẩn tiền hoàn và bỏ nhãn mẫu ở phần đã tích hợp. Phân biệt kỳ trống với lỗi có thể thử lại, không dùng số liệu mẫu thay thế. Không lộ số tiền cho người thiếu quyền xem tài chính.
