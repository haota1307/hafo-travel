# 04: Liên kết tour với điểm đến

**Spec:** [Tìm kiếm, lọc hành trình và đánh giá sau chuyến đi](../../../specs/tour-search-and-reviews.md)

**What to build:** Nhân viên chọn một hoặc nhiều điểm đến khi tạo và sửa hành trình. Tour cũ được liên kết khi xác định chắc chắn điểm đến và vẫn có thể tra cứu trong lúc chờ nhân viên xử lý.

**Blocked by:** [01. Quản lý danh mục điểm đến](01-destination-catalog.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/tour-search-and-reviews.md#nhu-cầu-người-dùng) số 3, 22, 23 và [tiêu chí nghiệm thu](../../../specs/tour-search-and-reviews.md#tiêu-chí-nghiệm-thu) số 1, 2 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Tạo tour Đà Nẵng – Hội An – Huế, mở lại trình chỉnh sửa, thay đổi lựa chọn rồi lưu. Các liên kết đúng theo định danh điểm đến, kể cả khi tên VI và EN khác nhau.
- [x] Chỉ tự liên kết nhãn cũ khi xác định được duy nhất điểm đến tương ứng. Mẫu có nhiều kết quả hoặc không khớp vẫn cho phép nhân viên chọn thủ công.
- [x] Đối chiếu trước và sau khi chuẩn hóa. Bản nháp, nội dung đã đăng, nhãn cũ, URL và khả năng mở tour chưa khớp được giữ nguyên.
- [x] Xóa điểm đến đang gắn với tour bị chặn trên Dashboard và qua API, có lý do và giữ liên kết. Khi không còn tour sử dụng, nhân viên có quyền xóa được.
- [x] Kiểm tra quyền sửa và đăng hành trình hiện có. Thay đổi liên kết không tự cấp quyền đăng cho người chỉ được sửa.
