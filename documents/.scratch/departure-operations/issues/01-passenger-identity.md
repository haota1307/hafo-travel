# 01: Giữ đúng định danh hành khách

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Khách và nhân viên có thể lần lượt sửa cùng một đơn mà vẫn nhận diện đúng từng người, kể cả trong đơn cũ có hai hành khách trùng tên.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 7, 25 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 5, 6, 7 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Với đơn cũ thiếu định danh, khách sửa khi còn hạn rồi nhân viên lưu từ Dashboard. Đọc lại qua BFF sau mỗi lần lưu cho thấy mỗi người có một mã riêng, ổn định qua các lần sửa.
- [x] Đổi tên, sửa ngày sinh hoặc sắp xếp lại danh sách giữ nguyên mã của người đang sửa. Thêm người mới cấp mã riêng. Không ghép người bằng tên hoặc vị trí dòng.
- [x] Từ chối mã lặp trong cùng danh sách và mã thuộc đơn khác. Kiểm tra lại cả hai đơn sau lỗi, dữ liệu và lịch sử không đổi.
- [x] Thử bằng phiên nhân viên thiếu quyền sửa đơn và khách không sở hữu đơn. Không cho phép lưu, không lộ ghi chú nội bộ trong phản hồi cho khách. Giữ các giới hạn nhóm tuổi và thời hạn sửa hiện có.
