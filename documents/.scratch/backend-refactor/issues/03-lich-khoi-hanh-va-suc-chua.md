# 03: Lịch khởi hành và sức chứa

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Nhân viên tạo và điều chỉnh lịch khởi hành, khách xem ngày mở bán, giá và số chỗ còn lại. Các màn hình sử dụng cùng dữ liệu chuyến vẫn cho kết quả nhất quán.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Tách quy tắc xác định chuyến được mở bán khỏi phần truy vấn. Chỉ gộp cách kiểm tra ngày khi định dạng và giới hạn ngày của các luồng giống nhau.
- [x] Đối chiếu ngày hợp lệ, ngày không tồn tại, chuỗi kèm giờ và giới hạn mở bán. Giữ nguyên định dạng, múi giờ, thứ tự trả lỗi và dữ liệu sau yêu cầu bị từ chối.
- [x] So sánh giá theo nhóm tuổi và số chỗ trên danh sách, chi tiết và lựa chọn công khai cho chuyến còn chỗ, vừa hết chỗ và đã đóng bán.
- [x] Giữ cách tính sức chứa cho đơn Chờ thanh toán còn hạn, hết hạn, Đã xác nhận và Đã hủy. Chỉ dùng chung biểu thức SQL ở các truy vấn có cùng điều kiện tính.
- [x] Khi hai yêu cầu cạnh tranh số chỗ cuối, đối chiếu kết quả từng yêu cầu và số chỗ đọc lại. Giữ nguyên giao dịch, khóa và thứ tự truy vấn liên quan đến sức chứa.

## Kết quả kiểm tra

Hai bộ test tạo chuyến và sức chứa đạt 12/12. Bốn bộ test liên quan đến giá, tạo và hủy đơn đạt 29/29 trên môi trường thử. Đã đối chiếu thứ tự lỗi HTTP cho ngày không tồn tại, năm 0000 và chuỗi ngày có giờ. Giữ biểu thức SQL tính chỗ của đơn Đã xác nhận và đơn Chờ thanh toán còn hạn.
