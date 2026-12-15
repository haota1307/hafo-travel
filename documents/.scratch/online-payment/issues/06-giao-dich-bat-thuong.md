# 06: Xử lý giao dịch bất thường

**What to build:** Payment giữ từng khoản tiền đã nhận để đối soát nếu chưa thể xác nhận chính xác yêu cầu tương ứng. [Spec thanh toán SePay](../../../specs/online-payment.md)

**Blocked by:** 04

**Status:** resolved

- [x] Qua nhà cung cấp giả lập, chuyển 3 triệu, 6 triệu hoặc hai lần 2,5 triệu cho yêu cầu 5 triệu đều cần đối soát. Không cộng dồn, yêu cầu tiếp tục chờ. Nếu sau đó chuyển đúng 5 triệu trong hạn, chỉ giao dịch này được xác nhận.
- [x] Nhận diện được `dh7k3m9` và `Nguyen Van A thanh toan DH7K3M9`. Thiếu mã, mã không tồn tại, `DH7K3M9X`, nhiều mã khác nhau hoặc mã nhà cung cấp mâu thuẫn với nội dung đều cần đối soát. Không ghép theo số tiền.
- [x] Hai giao dịch thật cùng chuyển đúng 5 triệu chỉ xác nhận một lần, giao dịch còn lại cần đối soát. Gửi lại cùng mã giao dịch không tạo thêm ngoại lệ.
- [x] Quan sát được `payment.event.reconciliation-required.v1` qua Outbox cho từng giao dịch cần đối soát. Truy được nguyên nhân và định danh giao dịch kể cả khi chưa xác định được yêu cầu.
