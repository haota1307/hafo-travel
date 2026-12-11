# 13: Đồng bộ Xem chi tiết Trang nội dung

[Spec Nội dung website](../../../specs/website-content.md#xem-chi-tiết-trang)

**What to build:** Người có quyền xem mở Trang có sẵn hoặc Trang nội dung tạo thêm trong dashboard và đọc Bản nháp đã lưu theo bố cục màn xem Hành trình. Từ màn này, họ có thể đổi ngôn ngữ, mở Bản đã đăng hoặc chuyển sang sửa theo quyền.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Mở **Xem chi tiết** từ danh sách Nội dung website. Nút quay lại và tiêu đề nằm trên một hàng riêng. Thanh bên dưới có VI/EN, badge trạng thái và các hành động phù hợp. Nội dung cuộn cùng dashboard.
- [ ] Với Trang chủ VI đã đăng và có Bản nháp mới, màn chi tiết hiện nội dung mới nhất đã lưu và trạng thái **Đã đăng · Có bản nháp mới**. **Xem trang công khai** mở Bản đã đăng ở tab mới.
- [ ] Với Trang nội dung tạo thêm có slug mới trong Bản nháp, **Xem trang công khai** vẫn mở URL của Bản đã đăng cùng ngôn ngữ. Nếu ngôn ngữ đang chọn chưa đăng, nút này được ẩn.
- [ ] Khi chọn ngôn ngữ chưa có Bản nháp, màn xem hiển thị **Chưa có bản dịch**. Người có quyền sửa mở được **Sửa trang** ở đúng ngôn ngữ. Người chỉ có quyền xem vẫn đọc được chi tiết và không thấy nút sửa.
