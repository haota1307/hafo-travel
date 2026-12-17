# 08: Trang nội dung và bản nháp

**What to build:** Người biên tập theo dõi từng trang từ khi tạo, lưu nháp và đăng đến lúc gỡ đăng, thay đổi người phụ trách, xóa mềm và khôi phục. [Spec Nhật ký hệ thống](../../../specs/system-audit-logs.md)

**Blocked by:** 01, 02

**Status:** resolved

- [x] Tạo trang qua BFF và phát lại cùng yêu cầu chỉ có một mục. Đổi người phụ trách ghi đúng nhân viên thao tác, tách biệt với người nhận phân công.
- [x] Hai lần tự lưu bản nháp có nội dung thay đổi ghi đúng hai phiên bản và ngôn ngữ. Lưu không đổi hoặc xung đột phiên bản không sinh mục. Không đưa nội dung bản nháp vào nhật ký.
- [x] Đăng và gỡ đăng đúng ngôn ngữ có hành động riêng. Xóa mềm trang đã đăng cả VI và EN chỉ có một mục xóa. Khôi phục tạo một mục riêng.
- [x] Dashboard VI/EN cho loại trừ lưu nháp trong khi vẫn thấy các lần đăng. Kiểm tra cùng bộ lọc ngày, phân hệ và số lượng theo hành động. Quy tắc loại trừ áp dụng được cho bản nháp hành trình khi có dữ liệu.
