# 04: Quản lý danh sách hành khách

**Spec:** [Quản lý đơn đặt tour](../../../specs/dashboard-bookings.md)

**What to build:** Nhân viên bổ sung danh sách theo từng nhóm tuổi và theo dõi tiến độ trên tab Hành khách.

**Blocked by:** [01](./01-tao-va-xem-don-dat-tour.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Có thể nhập khi tạo hoặc bổ sung sau với booking.update. Người đặt có thể không đi hoặc được sao chép bằng tùy chọn Người đặt cũng là hành khách.
- [x] Bắt buộc họ tên và nhóm tuổi. Ngày sinh, giới tính, số điện thoại và ghi chú tùy chọn. Không thu CCCD hoặc hộ chiếu.
- [x] Thiếu ngày sinh cho chọn nhóm thủ công. Nếu có ngày sinh, kiểm tra tuổi vào ngày đi, gồm đúng sinh nhật 2 và 12 tuổi theo mặc định. Với mốc người lớn 14 tuổi đã lưu, khách 12 tuổi vẫn là trẻ em.
- [x] Nhập 12/20 người vẫn tính tiền và giữ đủ 20 chỗ. BFF kiểm tra quyền, nhóm tuổi và khóa sửa sau ngày đi hoặc khi đã hủy. Thay đổi được ghi vào lịch sử.

Đối chiếu hành vi trên dashboard tiếng Việt và tiếng Anh với kết quả qua HTTP của BFF theo phạm vi kiểm thử trong spec.
