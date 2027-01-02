# 15: Tích hợp và nghiệm thu toàn bộ FE

**Spec:** [Refactor frontend và gỡ giao diện demo](../../../specs/frontend-refactor.md)

**What to build:** Đối chiếu frontend sau tích hợp với hành vi trước refactor và bàn giao kết quả có thể kiểm chứng.

**Blocked by:** 08, 09, 10, 11, 12, 13, 14

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Rà diff so với main và cả file mới. Kiểm tra code trùng, state dư, CSS, dependency, type và phạm vi thay đổi. Bảo toàn thay đổi riêng của người dùng.
- [x] Đối chiếu các tiêu chí spec trên dashboard, website, đăng nhập, giỏ hàng và Đơn đặt tour. Ghi rõ locale, theme, kích thước màn hình và luồng thực tế đã kiểm tra.
- [x] Chạy formatter, lint, TypeScript, test liên quan và production build. Phân biệt kết quả tự động với xác minh giao diện, ghi rõ phần chưa kiểm tra và dừng tiến trình đã bật.
- [x] Báo riêng vấn đề cần quyết định nghiệp vụ. Bàn giao thay đổi chưa stage trên nhánh tính năng, không tự commit, push, merge hoặc dùng Computer Use.

## Kết quả nghiệm thu

- Đã rà thay đổi so với main và các file mới. Không có route demo trong bản build. Cả hai ngôn ngữ giữ 48 nhãn dùng chung. Lockfile không thêm gói hoặc đổi phiên bản gói còn dùng.
- Production build, TypeScript, ESLint, Prettier trên file đã sửa và kiểm tra diff đều đạt. Lượt test rộng có 241 test đạt, 3 lỗi dữ liệu mẫu và 7 test trình duyệt được bỏ qua. Sau khi sửa dữ liệu quyền trong lịch sử đơn và cấp lại QR, chạy lại hai file liên quan đạt 5/5, tương ứng 244 test đạt trong nhóm ban đầu.
- Kiểm tra riêng các route trên bản build với BFF giả lập đã qua, gồm quyền dashboard, Trang nội dung và giữ lựa chọn tour khi đăng nhập. Bộ test trợ lý đạt 20/20 sau khi bổ sung hủy yêu cầu đọc hội thoại và bỏ qua phản hồi muộn.
- Trên Chrome với BFF giả lập đã kiểm tra form Vai trò, ba danh mục và quyền, thông báo khách hàng và nhân viên, lịch Đơn đặt tour tiếng Anh, thử lại hoàn tiền, đặt tour và mở lại QR. Kiểm tra xuất CSV thanh toán qua nhiều trang, quyền hủy, menu và lịch cập nhật QR đã đạt sau khi sửa dữ liệu mẫu và đồng bộ thời điểm tải trang.
- Đã mở trình biên tập và xem trước Hành trình ở tiếng Việt sáng và tiếng Anh tối. Đã kiểm tra Điểm đến trên desktop và 390 × 844, xuất CSV thanh toán ở 1440 × 900. Chưa xác minh nội dung iframe xem trước, mọi tổ hợp màn hình và theme, hoặc toàn bộ nghiệp vụ với backend thật. Chưa chạy đăng nhập đầu cuối với tài khoản Identity riêng.
- Đã dừng tiến trình kiểm thử và dọn worktree ticket. Bàn giao chưa stage trên nhánh tính năng. Không có thay đổi nghiệp vụ cần phê duyệt thêm.
