# 16: Kiểm chứng tích hợp Kafka với Saga

**What to build:** Lập trình viên kiểm chứng Saga giữ chỗ, chờ kết quả thanh toán qua Kafka và hoàn tất hoặc hoàn tác qua API công khai. [Spec Kafka](../../../specs/kafka.md)

**Blocked by:** 15

**Status:** resolved

- [x] Dùng lại ví dụ thanh toán với Kafka thật. Bên giữ chỗ và thu tiền được mô phỏng. Service liên kết `runId`, `step`, `commandKey`, `signalToken`, gửi lệnh và chờ bằng `WAIT_FOR_SIGNAL`.
- [x] Consumer chuyển kết quả qua `signal()`. Đọc tiến độ Saga và kiểm tra số lần tác vụ thực sự xảy ra. Thành công giữ chỗ và kết thúc `succeeded`, từ chối nhả chỗ đúng một lần và kết thúc `compensated`.
- [x] Kiểm thử tín hiệu đến sớm, trễ, trùng và mâu thuẫn theo quy tắc Saga hiện có. Mất phản hồi sau khi thu tiền không tự động thu lần nữa hay nhả chỗ khi chưa rõ kết quả.
- [x] README hướng dẫn chạy và đối chiếu trạng thái. Ví dụ nằm trong kiểm thử, không tạo phụ thuộc runtime giữa hai thư viện và không đổi nghiệp vụ ứng dụng.
