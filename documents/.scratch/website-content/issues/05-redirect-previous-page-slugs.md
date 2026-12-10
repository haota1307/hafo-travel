# 05: Đổi slug và chuyển hướng URL cũ

**What to build:** Người biên tập có thể điều chỉnh slug của trang tạo thêm theo từng ngôn ngữ. URL đã chia sẻ vẫn đưa khách đến đúng trang sau khi đăng slug mới. [Spec Nội dung website](../../../documents/specs/website-content.md)

**Blocked by:** [03 · Biên tập và đăng độc lập VI/EN](03-edit-and-publish-locales-independently.md)

**Status:** resolved

- [x] Builder gợi ý slug từ tiêu đề và cho chỉnh slug riêng của VI và EN. Lưu bản nháp với slug mới giữ URL đã đăng hiện tại.
- [x] Đăng slug mới cho VI chuyển hướng vĩnh viễn từ URL VI cũ sang URL VI mới. URL EN của cùng trang giữ nguyên.
- [x] Slug hiện tại và slug cũ đã dành cho một trang bị từ chối khi trang khác dùng lại trong cùng ngôn ngữ. Request bị từ chối giữ nguyên URL công khai hiện tại.
- [x] URL trang tạo thêm dùng `/{locale}/pages/{slug}` và link Hành trình cũ tiếp tục chuyển hướng theo quy ước hiện có.
