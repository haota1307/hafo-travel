# 08: Nhắc tự động trước 24 giờ

**Spec:** [Điều hành khởi hành](../../../specs/departure-operations.md)

**What to build:** Người đặt tour được nhắc đúng giờ hoặc nhận thư nhắc bù khi đơn đủ điều kiện muộn. Nhân viên theo dõi được kết quả trên chuyến.

**Blocked by:** [07](./07-manual-reminders.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 13, 14, 19 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 10, 11, 12, 15, 28 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Dùng đồng hồ kiểm soát được và đầu ra thử nghiệm của Notification. Với chuyến ngày 25/12 hẹn 23:00 ngày 24/12, gửi một lần lúc 23:00 ngày 23/12 theo giờ Việt Nam.
- [x] Thiếu thông tin bắt buộc thì chưa gửi. Nếu bổ sung đủ lúc 15:00 ngày 24/12, xác nhận đơn muộn hoặc chuyển đến chuyến trong khoảng 24 giờ trước giờ hẹn thì gửi bù ngay cho đơn chưa được nhắc trên chuyến này.
- [x] Tạm dừng khi đơn chờ hủy hoặc đổi. Kiểm tra lại sau khi rút hoặc từ chối yêu cầu. Không gửi cho đơn đã hủy, đơn đã rời chuyến, từ giờ hẹn trở đi hoặc sau khi chuyến khởi hành.
- [x] Tính lại mốc khi thay đổi giờ hẹn cho đơn chưa được nhắc. Không gửi lặp vì đổi giờ, xử lý lại cùng sự kiện hoặc thử lại sau lỗi. Lịch sử thông báo ghi nhận hệ thống là tác nhân và phản ánh đúng số thư.
