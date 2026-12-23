# 11: Bắt đầu tập trung

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Nhân viên chủ động bắt đầu tập trung đoàn từ ngày hẹn. Khách thấy hướng dẫn liên hệ nhân viên khi đã qua thời điểm tự chỉnh sửa.

**Blocked by:** [06](./06-meeting-details.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 20, 21, 35, 36 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 17, 18, 26, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ người có quyền Điểm danh chuyển được từ Chuẩn bị sang Đang tập trung, từ ngày tập trung theo giờ Việt Nam. Thử trước ngày hẹn và khi thiếu quyền qua BFF đều bị từ chối.
- [x] Chuyến hẹn tối hôm trước có thể bắt đầu ngay trong ngày hẹn. Sau thao tác, khách không tự sửa hành khách hoặc tạo yêu cầu hủy, đổi chuyến mới. Kiểm tra cả trang khách và API. Không kéo dài các hạn cũ.
- [x] Bắt đầu tập trung không tự đóng bán. Khi còn mở bán và còn chỗ, nhân viên đủ quyền vẫn tạo được đơn xác nhận ngay trong ngày khởi hành. Không thay đổi quy tắc đặt tour khác.
- [x] Đối chiếu trạng thái trên Lịch khởi hành và trang điều hành, thời gian và người thực hiện trong lịch sử chuyến và Nhật ký hệ thống.
