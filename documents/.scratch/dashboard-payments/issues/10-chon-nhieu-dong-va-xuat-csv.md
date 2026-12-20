# 10: Chọn nhiều dòng và xuất CSV

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên chọn dòng qua nhiều trang kết quả trong từng danh sách để xuất đúng dữ liệu đang cần đối chiếu.

**Blocked by:** [08](./08-tra-cuu-yeu-cau.md), [09](./09-tra-cuu-giao-dich.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Trong mỗi danh sách, chọn dòng ở ít nhất hai trang, chuyển trang vẫn hiện đúng số đã chọn và có thể bỏ chọn. Không lẫn lựa chọn giữa hai danh sách.
- [x] CSV chứa đúng các bản ghi đã chọn một lần và các cột dữ liệu đang hiển thị. Thử ẩn cột, bật cột tùy chọn và kiểm tra tệp với tên tiếng Việt.
- [x] Chỉ người có quyền xem được xuất. Không có thao tác xác nhận tiền, đối soát hàng loạt hoặc xóa dữ liệu.
- [x] Kiểm tra thao tác chọn và nội dung tệp thực tế trên giao diện với dữ liệu phân trang từ BFF.
