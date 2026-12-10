# 10: Chuyển trang Liên hệ vào builder

**What to build:** Đưa trang Liên hệ vào Nội dung website để người biên tập sửa và đăng phần nội dung của từng ngôn ngữ. Khối tư vấn tiếp tục xử lý luồng Liên hệ và luồng khách chọn chuyến. [Spec Nội dung website](../../../documents/specs/website-content.md)

**Blocked by:** [03 · Biên tập và đăng độc lập VI/EN](03-edit-and-publish-locales-independently.md), [04 · Biên tập bố cục bằng các khối dùng chung](04-edit-layout-with-shared-blocks.md)

**Status:** resolved

- [x] Trang Liên hệ xuất hiện trong danh sách ở trạng thái đã đăng cả VI lẫn EN. Hai URL giữ nội dung và metadata hiện tại sau khi chuyển.
- [x] Có thể sửa nội dung và sắp xếp khối bằng builder rồi đăng riêng từng ngôn ngữ. Khối form Liên hệ vẫn có mặt và nhận đúng hành trình, lịch khởi hành và số khách từ luồng chọn chuyến.
- [x] Luồng gửi tư vấn chung vẫn dùng được. Chạy lại quá trình chuyển dữ liệu giữ các chỉnh sửa đã thực hiện.
