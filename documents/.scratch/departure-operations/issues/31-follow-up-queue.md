# 31: Quản lý công việc tổng hợp

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên tra cứu Công việc cần xử lý trên nhiều chuyến và nhận biết chuyến nào còn việc quá hạn.

**Blocked by:** [28](./28-handover-tasks.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 62, 63, 65 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 44, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Lọc việc của tôi, chưa hoàn thành, đến hạn hôm nay, quá hạn, loại việc, phụ trách và chuyến. Đối chiếu kết quả qua BFF với tab từng chuyến, kể cả khi đổi phân công hoặc hạn.
- [x] Danh sách chuyến ghi Đã xử lý xong hoặc số việc mở và quá hạn bên cạnh trạng thái điều hành. Đến hạn hôm nay không đồng nghĩa đã quá hạn.
- [x] Thêm phản ánh hoặc hóa đơn đến muộn sau khi đã xử lý xong làm tiến độ cập nhật trên cả hai màn hình. Đóng việc cuối thì hết cảnh báo, chuyến vẫn Đã hoàn thành.
- [x] Phiên chỉ Xem không sửa được. Liên kết đến đơn và tài chính tôn trọng quyền trang tương ứng. Khách không thấy công việc nội bộ.
