# 01: Chuẩn hóa ESLint

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Người phát triển nhận được cảnh báo có thể kiểm chứng khi viết code sai quy ước. Việc kiểm tra chạy được trên cả app và thư viện, kể cả các bộ test có ngoại lệ import đã được cho phép.

**Blocked by:** None (can start immediately)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Đối chiếu cấu hình ESLint thực tế trên một app và một thư viện trước khi bổ sung rule. Giữ quy tắc dấu ngoặc nhọn cho nhánh điều kiện và vòng lặp, cùng ranh giới module của Nx.
- [x] Kiểm tra bằng các cặp mẫu hợp lệ và vi phạm. Import hoặc biến không dùng bị phát hiện, import hợp lệ trong app và ngoại lệ test hiện có vẫn qua lint.
- [x] Điều kiện luôn đúng hoặc luôn sai bị phát hiện khi có đủ thông tin kiểu. Điều kiện có thể thay đổi theo dữ liệu hợp lệ vẫn được chấp nhận.
- [x] Không đặt giới hạn cứng về số dòng, số tham số hay cấm regex. Không mở rộng ngoại lệ import hoặc tắt rule trên toàn workspace để làm sạch kết quả.
- [x] So sánh kết quả lint trước và sau trên cùng phạm vi. Xác minh các thành phần NestJS gọi qua decorator và dependency injection vẫn được đăng ký nếu có dọn code theo kết quả lint.

## Kết quả kiểm tra

Kiểm tra 17 mẫu ESLint cho app và thư viện, gồm cả ngoại lệ import trong test. Cả 17 mẫu đạt. Lần chạy đầu trên 836 file có 0 lỗi và 323 cảnh báo từ quy tắc kiểm tra điều kiện theo kiểu. Giữ cảnh báo để rà từng trường hợp, đặc biệt khi kiểu tĩnh không phản ánh đầu vào lúc chạy.
