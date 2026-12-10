# 06: Chèn Liên kết nội bộ

**What to build:** Trong nội dung đang soạn, người biên tập chọn một Trang nội dung làm đích hoặc nhập URL ngoài. Website xác định URL của trang đích theo ngôn ngữ khách đang xem. [Spec Nội dung website](../../../documents/specs/website-content.md)

**Blocked by:** [04 · Biên tập bố cục bằng các khối dùng chung](04-edit-layout-with-shared-blocks.md), [05 · Đổi slug và chuyển hướng URL cũ](05-redirect-previous-page-slugs.md)

**Status:** resolved

- [x] Editor cho chọn Trang nội dung và lưu tham chiếu đến trang đích. Có thể nhập URL ngoài và mở đúng đích từ trang công khai.
- [x] Khi trang đích đổi slug rồi đăng lại, liên kết trỏ đến URL mới của cùng ngôn ngữ mà người biên tập không cần sửa hoặc đăng lại trang chứa liên kết.
- [x] Khi trang đích chưa đăng cùng ngôn ngữ, editor báo trạng thái và website hiển thị phần chữ dưới dạng văn bản. Sau khi bản phù hợp được đăng, liên kết tự hoạt động.
