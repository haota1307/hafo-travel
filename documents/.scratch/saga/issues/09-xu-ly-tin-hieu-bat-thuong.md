# 09: Xử lý tín hiệu bất thường

**What to build:** Service có thể tiếp nhận phản hồi đến sớm, lặp hoặc sai thời điểm mà vẫn giữ đúng kết quả của từng lần chạy và từng bước. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [08. Chờ tín hiệu có thời hạn](08-cho-tin-hieu-co-thoi-han.md)

**Status:** resolved

- [x] Từ chối tín hiệu sai mã lần chạy, sai bước hoặc thuộc bước chưa phát lệnh. Tiến độ và lệnh phát ra giữ nguyên.
- [x] Cho bên nhận trả tín hiệu ngay khi nhận lệnh, trước khi worker ghi xong trạng thái chờ. Sau khi khởi động lại, tín hiệu vẫn được áp dụng đúng một lần.
- [x] Gửi đồng thời nhiều bản cùng định danh và nội dung. Chỉ một kết quả được áp dụng và bước tiếp theo chỉ tạo một tác động.
- [x] Tín hiệu đến muộn hoặc cùng định danh nhưng nội dung mâu thuẫn để lại dấu vết đối soát. Không tự đảo kết quả, mở lại quy trình đã dừng hay phát thêm lệnh.
- [x] Kiểm chứng qua `@common/saga` trên PostgreSQL và MongoDB thật bằng cách thay đổi thứ tự phản hồi và thời điểm khởi động lại.
