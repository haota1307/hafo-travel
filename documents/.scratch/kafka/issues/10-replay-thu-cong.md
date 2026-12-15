# 10: Replay message thủ công

**What to build:** Người vận hành phát lại một bản ghi DLT qua thư viện cho đúng nhóm cần xử lý. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 09

**Status:** resolved

- [x] Chọn bản ghi theo topic DLT, partition và offset. Dùng topic replay riêng của nhóm, giữ `messageId`, `processId`, key và dữ liệu gốc.
- [x] Trên Kafka thật, cho một trong hai nhóm gặp lỗi. Sau khi sửa nguyên nhân và replay, chỉ nhóm lỗi nhận lại thông điệp. Nhóm đã thành công không lặp lại tác vụ.
- [x] Ghi lịch sử để đối chiếu lần replay với bản ghi gốc và kết quả gửi. Báo rõ khi không tìm thấy bản ghi hoặc gửi thất bại. Replay lỗi không tạo vòng lặp phát lại tự động.
- [x] Hướng dẫn thao tác thủ công và nêu rõ thông điệp cũ có thể được xử lý sau cập nhật mới.
