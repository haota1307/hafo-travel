# 10: Áp dụng chính sách cho hành trình

**Spec:** [Quản lý danh mục dùng chung](../../../specs/shared-catalogs.md)

**What to build:** Nhân viên tạo hành trình với chính sách mặc định, chọn chính sách khác hoặc thiết lập riêng hai mốc tuổi mà vẫn bảo toàn cấu hình cũ.

**Blocked by:** [09](09-default-age-policy.md)

**Status:** resolved

**Type:** enhancement

Đối chiếu [nhu cầu người dùng](../../../specs/shared-catalogs.md#nhu-cầu-người-dùng) số 10, 18, 24, 28, 29, 36, 39 và [tiêu chí nghiệm thu](../../../specs/shared-catalogs.md#tiêu-chí-nghiệm-thu) số 4, 7, 10, 15, 21, 26 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Tạo hành trình sau khi đổi mặc định thấy chính sách mới được chọn sẵn. Đọc lại hành trình đã lưu trước đó thấy mốc tuổi cũ. Chỉ hiển thị chính sách đang hoạt động trong bộ chọn mới.
- [x] Người được phép sửa và đăng hành trình có thể thay đổi chính sách đã áp dụng mà không cần quyền quản trị danh mục. Người thiếu quyền đăng vẫn chỉ xem mốc tuổi trên hành trình đã lưu.
- [x] Chỉ khi tìm tên không có kết quả, người có quyền Tạo mới thấy đề nghị thêm chính sách với tên đã điền sẵn. Hủy giữ nguyên lựa chọn và dữ liệu đang nhập. Tạo thành công tự chọn chính sách mới. Người thiếu quyền không tạo được qua API.
- [x] Khi chọn chính sách có sẵn, khóa cả hai ô tuổi. Chọn Thiết lập riêng để sửa mốc và lưu độc lập. Hành trình từng tùy chỉnh khi còn liên kết vẫn giữ nhãn Đã tùy chỉnh. Chặn xóa chính sách còn tham chiếu. Sửa mục gốc không tự thay mốc đã áp dụng.
- [x] Không hiển thị nút thêm hoặc áp dụng mặc định dưới bộ chọn. Hành trình mới vẫn chọn sẵn mặc định. Khi chọn chính sách từ danh sách và lưu, đọc lại ở VI và EN thấy đủ hai mốc tuổi. Giữ giá từng nhóm trên lịch khởi hành.
- [x] Chuyển dữ liệu cũ chỉ liên kết hành trình chưa có mốc hoặc có mốc 2 và 12 với Tiêu chuẩn. Các cặp khác giữ dạng riêng. Đối chiếu nhãn điểm đến, thông tin tập trung và mốc đã lưu trên các đơn cũ trước và sau chuyển đổi.
