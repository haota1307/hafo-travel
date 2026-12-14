# 04: Chạy tuần tự có điều kiện

**What to build:** Lập trình viên khai báo chuỗi bước TypeScript để bước sau dùng kết quả đã xác nhận của bước trước và bỏ qua phần không áp dụng. [Spec Saga](../../../specs/saga.md)

**Blocked by:** [01. Chạy Saga đầu tiên](01-chay-saga-dau-tien.md)

**Status:** resolved

- [x] Chạy quy trình mẫu gồm ba bước với đầu vào và kết quả có kiểu rõ ràng. Bên nhận quan sát thứ tự lệnh đúng như khai báo và dữ liệu của bước trước đến đúng bước sau.
- [x] Khi bước đầu chưa trả kết quả, bước sau chưa phát lệnh. Khi bước đầu bị từ chối, các bước còn lại không chạy.
- [x] Chạy lại quy trình với đầu vào khác làm điều kiện của bước giữa không thỏa. Bước đó không phát lệnh, bước cuối vẫn nhận đúng dữ liệu và có thể hoàn tất.
- [x] Kiểm tra cả hai nhánh qua tiến độ và lệnh quan sát được từ `@common/saga` trên PostgreSQL và MongoDB thật.
