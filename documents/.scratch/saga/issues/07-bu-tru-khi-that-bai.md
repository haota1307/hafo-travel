# 07: Bù trừ khi thất bại

**What to build:** Khi một bước đã xác nhận thất bại và không còn được thử lại, service có thể bù ngược các thay đổi đã hoàn tất theo khai báo của quy trình. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [05. Phục hồi khi đổi worker](05-phuc-hoi-khi-doi-worker.md)

**Status:** resolved

- [x] Sau hai bước thành công có hành động bù, cho bước kế tiếp bị từ chối vĩnh viễn. Bên nhận thấy lệnh bù bước thứ hai rồi bước thứ nhất, không có lệnh tiến nào sau bước lỗi.
- [x] Bước đã bỏ qua, chưa chạy, bị từ chối hoặc không khai báo hành động bù không phát lệnh bù. Mỗi lệnh bù dùng khóa riêng khác khóa thực hiện của cùng bước.
- [x] Dừng sau lần bù thành công đầu tiên rồi khởi động lại. Worker chỉ xử lý phần còn lại. Kết quả cho biết quy trình đã bù xong.
- [x] Nếu bước bù hiện tại thất bại, giữ tiến độ ở bước đó. Nếu bước tiến chưa rõ kết quả, không tự bắt đầu bù.
- [x] Kiểm tra thứ tự và tác động của lệnh mô phỏng qua `@common/saga` trên PostgreSQL và MongoDB thật, kể cả khi thay worker giữa hai bước bù.
