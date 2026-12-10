# URL công khai và liên kết của Trang nội dung

Trang tạo thêm dùng `/{locale}/pages/{slug}` vì route một đoạn `/{locale}/{slug}` đang xử lý liên kết Hành trình cũ. Năm Trang có sẵn phục vụ tại `/{locale}`, `/{locale}/experiences`, `/{locale}/contacts`, `/{locale}/terms-and-conditions` và `/{locale}/privacy-policy`.

Mỗi ngôn ngữ của trang tạo thêm có slug riêng. Khi đăng slug mới, slug cũ vẫn thuộc về trang đó và URL cũ chuyển hướng vĩnh viễn đến URL mới của cùng ngôn ngữ.

Liên kết nội bộ tham chiếu đến ID ổn định của trang đích và lấy URL đã đăng của ngôn ngữ đang xem. Khi bản cùng ngôn ngữ chưa đăng, phần chữ của liên kết hiển thị dưới dạng văn bản. Navigation động sau này có thể dùng cùng danh mục trang và cách lấy URL.
