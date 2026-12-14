# 12: Giữ phiên bản đang chạy

**What to build:** Service có thể triển khai định nghĩa mới trong khi lần chạy cũ tiếp tục nhận tín hiệu và xử lý theo phiên bản lúc khởi tạo. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [08. Chờ tín hiệu có thời hạn](08-cho-tin-hieu-co-thoi-han.md)

**Status:** resolved

- [x] Khởi tạo theo phiên bản đầu và dừng khi đang chờ tín hiệu. Triển khai phiên bản mới có bước tiếp theo khác, đồng thời duy trì định nghĩa cũ.
- [x] Sau khi khởi động lại, tra cứu lần chạy cũ vẫn thấy phiên bản, bước chờ và thời hạn ban đầu. Tín hiệu của lần chạy cũ chỉ kích hoạt bước thuộc định nghĩa cũ.
- [x] Khởi tạo lần chạy mới theo phiên bản mới, gửi tín hiệu cho từng lần chạy và đối chiếu lệnh mô phỏng. Không có lần chạy nào chuyển nhầm phiên bản.
- [x] Chạy cùng kịch bản thay phiên bản qua `@common/saga` trên PostgreSQL và MongoDB thật.
