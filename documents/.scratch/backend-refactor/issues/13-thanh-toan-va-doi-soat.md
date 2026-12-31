# 13: Thanh toán và đối soát

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Khách và nhân viên xem đúng Khoản cần thu. Khi nhận tiền qua webhook, đồng bộ giao dịch hoặc thu tiền mặt, Payment và Booking vẫn phản ánh đúng số tiền và kết quả đối soát.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Tách bước đọc dữ liệu nhà cung cấp, xác định giao dịch khớp và ghi nhận tiền. Giữ thứ tự xử lý, quy tắc về thời gian và cách nhận diện cùng một giao dịch.
- [x] Đối chiếu tạo, đọc, hủy và hết hạn Yêu cầu thanh toán. Giữ giới hạn số tiền, mã tham chiếu, định dạng thời gian và lỗi khi thiếu quyền hoặc yêu cầu không hợp lệ.
- [x] Với dữ liệu nhà cung cấp thử nghiệm, nhận cùng giao dịch qua webhook và đồng bộ. Kiểm tra số tiền trên đơn chỉ được tính một lần và giao dịch đến muộn vẫn được phân loại như trước.
- [x] So sánh các trường hợp Đã khớp, Cần đối soát và Đã đối soát. Kiểm tra lập và hủy Phiếu thu tiền mặt, lịch sử, tổng tiền và số tiền còn phải thu sau mỗi thao tác.
- [x] Giữ giao dịch ghi nhận tiền, cơ chế chống trùng và phát sự kiện. Khi xử lý bị gián đoạn rồi tiếp tục, đọc lại Payment và Booking để đối chiếu trạng thái, số tiền, nhật ký và thông báo.

## Kết quả kiểm tra

21 bộ Payment có 108/108 ca đạt. Đã sửa đồng hồ fixture của ca hủy và giao dịch muộn, kiểm tra nhật ký hết hạn theo thời điểm ghi trong lịch sử. Đối chiếu cả webhook và đồng bộ, thu tiền mặt, chống trùng và phục hồi. Trong 3 bộ HTTP tích hợp dùng chung với ticket 14, 126 ca đạt, 3 ca trình duyệt chưa bật và 2 ca lỗi ở lượt chạy cùng build, lint. Chạy riêng 5 ca liên quan với cùng giới hạn thời gian đều đạt, gồm cả 2 ca trên.
