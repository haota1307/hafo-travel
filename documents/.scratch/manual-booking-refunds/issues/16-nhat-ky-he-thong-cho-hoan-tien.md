# 16: Nhật ký hệ thống cho hoàn tiền

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Người kiểm tra nội bộ theo dõi được ai đã lập, bổ sung chứng từ và hủy từng phiếu mà không cần mở dữ liệu riêng tư của chứng từ.

**Blocked by:** [07](./07-huy-phieu-hoan-tien.md), [15](./15-bo-sung-chung-tu-sau-khi-lap-phieu.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 23. Tiêu chí 24 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Lập phiếu, bổ sung chứng từ một lần và hủy phiếu tạo đúng ba mục tương ứng trong Nhật ký hệ thống. Phân biệt thời điểm thao tác với thời điểm trả tiền.
- [x] Đối chiếu được người thực hiện, thời gian, mã phiếu, mã đơn, số tiền và nội dung thay đổi. Không ghi nội dung tệp, đường dẫn xem hoặc tải tệp vào nhật ký.
- [x] Khi thao tác bị từ chối không có bản ghi thay đổi thành công. Giao lại cùng sự kiện không tạo thêm mục. Sau khi hủy vẫn xem được các lần thao tác trước đó.
- [x] Qua BFF, đọc lại nhật ký bằng tài khoản đủ quyền sau khi xử lý nền và kiểm tra tài khoản thiếu quyền không đọc được. Đối chiếu với lịch sử thực tế trên phiếu.
