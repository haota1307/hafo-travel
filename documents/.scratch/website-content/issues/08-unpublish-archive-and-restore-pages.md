# 08: Gỡ đăng, lưu trữ và khôi phục trang tạo thêm

**What to build:** Người có quyền gỡ riêng một ngôn ngữ hoặc lưu trữ cả trang tạo thêm. Chế độ xem **Đã lưu trữ** cho tìm trang và khôi phục nội dung về Bản nháp. [Spec Nội dung website](../../../documents/specs/website-content.md)

**Blocked by:** [03 · Biên tập và đăng độc lập VI/EN](03-edit-and-publish-locales-independently.md)

**Status:** resolved

- [x] Gỡ đăng VI trả `404` cho URL VI, giữ bản EN đang công khai và giữ nội dung VI để có thể đăng lại.
- [x] Lưu trữ rút cả hai ngôn ngữ khỏi website và đưa trang vào chế độ xem **Đã lưu trữ**. Khôi phục đưa các bản về nháp. URL chỉ hoạt động lại sau khi được đăng.
- [x] Đăng/Gỡ đăng và Lưu trữ/Khôi phục là các nhóm quyền trong ma trận vai trò. Quản trị viên hiện tại nhận đủ quyền, và BFF từ chối thao tác trực tiếp của người thiếu quyền.
- [x] Các thao tác gỡ đăng và lưu trữ áp dụng cho từng trang tạo thêm. BFF từ chối yêu cầu tương ứng đối với một Trang có sẵn.
