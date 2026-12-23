# 17: Lịch sử hoàn tiền phía khách hàng

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Chủ tài khoản mở chi tiết đơn của mình để đối chiếu số đã thu, số đã hoàn và từng lần nhận lại tiền.

**Blocked by:** [07](./07-huy-phieu-hoan-tien.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 38. Tiêu chí 25 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Hiển thị tổng đã thu, tổng đã hoàn và trạng thái hoàn tiền. Mỗi lần hoàn còn hiệu lực chỉ hiển thị mã phiếu, số tiền, thời điểm thực trả và hình thức hoàn.
- [x] Hoàn một phần rồi hoàn hết cập nhật đúng tổng và trạng thái. Hủy một phiếu loại đúng khoản đó khỏi danh sách và tổng tiền. Hủy phiếu cuối cùng đưa trạng thái về Chưa hoàn tiền.
- [x] Không trả cho khách phiếu đã hủy, thông tin hủy, mã giao dịch ngân hàng, ghi chú, người thực hiện, hạn mức có thể hoàn thêm hoặc chứng từ nội bộ, kể cả trong phản hồi HTTP.
- [x] Qua BFF, chỉ tài khoản liên kết với đơn truy cập được. Tài khoản khác trùng thông tin liên hệ vẫn bị từ chối. Kiểm tra trên trình duyệt với hai tài khoản và đối chiếu chi tiết đơn trước, sau khi hủy phiếu.
