# 03: Biên tập và đăng độc lập VI/EN

**What to build:** Người biên tập tạo và soạn bản VI/EN riêng. Người có quyền đăng có thể đưa từng bản lên website khi sẵn sàng, kể cả khi đang có một lượt tự lưu. [Spec Nội dung website](../../../documents/specs/website-content.md)

**Blocked by:** [02 · Biên tập và đăng một trang VI](02-edit-and-publish-vietnamese-page.md)

**Status:** resolved

- [x] Trang mới hiển thị **Chưa có bản dịch** ở cột EN. Sau khi tạo EN, hai cột VI/EN hiển thị đúng trạng thái. Bản đã đăng có nháp mới hiển thị cả hai thông tin.
- [x] Chuyển qua lại giữa VI và EN giữ Bản nháp và nội dung đang sửa riêng của từng bản. Đăng một bản chỉ cập nhật URL công khai của ngôn ngữ đó.
- [x] Khi hai người lưu cùng phiên bản, lượt lưu xung đột báo lỗi, giữ phần nội dung đang nhập và giữ bản đã lưu trước đó. Lỗi tự lưu cũng giữ nội dung đang nhập.
- [x] Khi đăng trong lúc tự lưu, nội dung mới nhất của đúng ngôn ngữ được đăng. Xem trước và Bản đã đăng vẫn đọc đúng phiên bản của chúng.
- [x] URL của ngôn ngữ chưa đăng trả `404`. Bộ chuyển ngôn ngữ và `hreflang` chỉ dùng các URL đã đăng, kể cả khi hai ngôn ngữ có slug khác nhau.
