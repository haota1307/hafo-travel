# 01: Khôi phục gửi nhật ký Audit

**What to build:** Người xem nhật ký thấy mỗi thay đổi quản trị đúng một lần sau khi Audit hoạt động trở lại, kể cả khi nhiều tiến trình Identity thay nhau gửi. Dùng chính luồng Audit để tách cơ chế điều phối Outbox dùng chung. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Ghi thay đổi quản trị và sự kiện trong cùng giao dịch. Thử hủy giao dịch và xác nhận cả dữ liệu thay đổi lẫn nhật ký đều không xuất hiện.
- [x] Thư viện chung đảm nhiệm lập lịch, khóa xử lý có thời hạn, điều chỉnh thời gian chờ và quản lý lỗi. Identity tiếp tục chạy tác vụ nền và sở hữu dữ liệu Audit Outbox.
- [x] Dừng tiến trình giữ khóa khi đang gửi. Sau khi khóa hết hạn, tiến trình khác tiếp quản. Phản hồi đến muộn từ tiến trình cũ không được thay đổi kết quả của tiến trình mới.
- [x] Khi Audit gián đoạn, thử lại vô thời hạn với khoảng chờ tăng dần, có độ lệch ngẫu nhiên và tối đa 60 giây. Mỗi lần lỗi có log có cấu trúc. Cảnh báo sau 10 lần thất bại liên tiếp và tiếp tục thử.
- [x] Chỉ xóa mục chờ sau khi Audit xác nhận đúng mã sự kiện. Mất phản hồi sau khi Audit ghi thành công rồi gửi lại cùng mã và nội dung vẫn chỉ tạo một dòng nhật ký. Lỗi vĩnh viễn dừng tự gửi và giữ mục lỗi để xử lý thủ công. Cùng mã nhưng khác nội dung bị từ chối.
- [x] Kiểm thử tích hợp với MongoDB và hai tiến trình xử lý. Đọc lại nhật ký qua HTTP của BFF để kiểm chứng kết quả sau khi phục hồi.
