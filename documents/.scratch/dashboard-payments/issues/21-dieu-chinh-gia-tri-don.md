# 21: Điều chỉnh giá trị đơn

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên đổi giá, số khách hoặc chuyến và thấy số phải thu mới, khoản thừa và các QR cần ngừng sử dụng.

**Blocked by:** [07](./07-thu-bo-sung.md), [11](./11-huy-mot-yeu-cau.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Tính lại tiền còn phải thu theo giá trị mới, giữ nguyên các giao dịch thành công. Tăng giá làm tăng phần còn thiếu, giảm giá xuống dưới số đã thu hiện **Thanh toán thừa**.
- [x] Đã thu 3 triệu, giá trị giảm còn 2 triệu thì cảnh báo thừa 1 triệu, còn phải thu 0, không tự hoàn tiền.
- [x] Nếu tổng đang chờ vượt mức mới, hủy từ yêu cầu mới nhất đến khi hợp lệ. Với QR 4 triệu rồi 2 triệu, hạn mức giảm từ 6 xuống 5 triệu chỉ hủy QR 2 triệu.
- [x] Cho tạo lại yêu cầu phù hợp. Khoản cũ đã đóng không tự được ghi nhận khi ngân hàng báo muộn. Kiểm tra số tiền, trạng thái và lịch sử sau khi đọc lại qua HTTP.
