# 11: Hành trình

**What to build:** Người quản lý tra cứu được quá trình biên tập hành trình theo ngôn ngữ, thay đổi mốc tuổi và việc xóa hành trình. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 10

**Status:** resolved

- [x] Tạo hành trình qua BFF rồi gửi lại cùng khóa có đúng một mục tạo. Xóa nhiều hành trình chỉ ghi những hành trình đã xóa, cùng mã xử lý.
- [x] Lưu hai bản nháp thực sự khác nhau và đăng một bản. Từng mục có đúng người sửa, ngôn ngữ và phiên bản tương ứng. Không lưu nội dung bản nháp. Lưu không đổi hoặc xung đột không tạo mục.
- [x] Thêm, sửa và xóa mốc tuổi là thay đổi của hành trình, không nhân đôi theo số ngôn ngữ. Thao tác thất bại không có mục.
- [x] Tra cứu theo mã hành trình trên dashboard VI/EN. Lọc theo hành động để phân biệt lưu nháp và đăng. Dùng cùng cách phân loại bản nháp cho cả trang nội dung và hành trình để có thể loại trừ cả hai khi nghiệm thu tích hợp.
