# 10: Đối soát kết quả chưa rõ

**What to build:** Khi mất phản hồi hoặc hết hạn chờ, service xác minh kết quả thực tế trước khi tiếp tục hoặc bù. Người vận hành có thể xác nhận kết quả nếu không đủ căn cứ để tự xử lý. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [06. Thử lại an toàn](06-thu-lai-an-toan.md), [07. Bù trừ khi thất bại](07-bu-tru-khi-that-bai.md), [08. Chờ tín hiệu có thời hạn](08-cho-tin-hieu-co-thoi-han.md)

**Status:** resolved

- [x] Mô phỏng đã thu tiền rồi mất phản hồi. Tra cứu kết quả hoặc gửi lại với cùng khóa khi bên nhận còn bảo đảm chống trùng phải cho một tác động duy nhất. Không nhả chỗ chỉ vì hết hạn.
- [x] Nếu chưa thể xác minh và việc gửi lại không an toàn hoặc đã hết giới hạn, dừng để đối soát. Tra được bước, số lần thử và nguyên nhân. Khởi động lại không tự tiếp tục hoặc bù.
- [x] Qua hàm nội bộ, xác nhận thành công cho phép tiếp tục. Trong kịch bản khác, xác nhận thất bại cuối cùng dẫn đến bù đúng các bước đã thành công.
- [x] Lưu người thực hiện, thời điểm, lý do và kết quả xác nhận. Từ chối xác nhận không còn phù hợp sau khi trạng thái thay đổi, kể cả hai người cùng can thiệp.
- [x] Chạy các tình huống qua `@common/saga` với bên nhận mô phỏng trên PostgreSQL và MongoDB thật. Không cần endpoint quản trị hoặc dịch vụ thanh toán thật.
