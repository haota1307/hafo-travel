# 26: Xác nhận kết thúc chuyến

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên xác nhận đoàn đã về, lưu kết quả tổ chức và nhận cảnh báo nếu quá ngày dự kiến.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 36, 54, 55, 56 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 40, 41, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Chỉ Sửa điều hành được xác nhận từ Đã khởi hành. Từ chối khi chưa đi, đã hủy, đã hoàn thành hoặc đoàn chưa về. Dùng ngày đi và thời lượng nếu có để cảnh báo quá ngày, không tự hoàn thành.
- [x] Hiển thị số đăng ký, tham gia và vắng theo điểm danh, cho ghi ngoại lệ tách đoàn. Không yêu cầu điểm danh lại. Chặn khi chưa rõ tình trạng khách, sự cố an toàn chưa kiểm soát hoặc cấp cứu chưa được tiếp nhận.
- [x] Nhập ngày giờ về thực tế, chọn một trong ba kết quả theo spec. Yêu cầu lý do nếu lệch ngày, mô tả thay đổi chương trình hoặc sự cố dù về đúng ngày. Ghi chú tổng kết tùy chọn.
- [x] Đọc lại Dashboard và HTTP thấy Đã hoàn thành, còn đóng bán, đúng người xác nhận, thời điểm xác nhận và giờ về riêng biệt. Khi thiếu điều kiện, lịch sử và trạng thái không đổi.
