# 20: Đồng bộ SePay

**Spec:** [Quản lý thanh toán trên dashboard](../../../specs/dashboard-payments.md)

**What to build:** Nhân viên có quyền kiểm tra lại lịch sử chuyển khoản theo khoảng thời gian để bổ sung tiền về bị thiếu thông báo.

**Blocked by:** [09](./09-tra-cuu-giao-dich.md)

**Status:** resolved

## Tiêu chí nghiệm thu

- [x] Chỉ trang giao dịch có nút **Đồng bộ giao dịch** theo quyền Sửa của trang này. Người chỉ có quyền xem hoặc đối soát không được chạy đồng bộ qua HTTP.
- [x] Chọn được khoảng thời gian hợp lệ. Từ chối mốc kết thúc trước mốc bắt đầu. Hiển thị kết quả hoặc lỗi để nhân viên có thể thử lại.
- [x] Dùng lịch sử SePay mô phỏng bổ sung giao dịch thiếu webhook. Đồng bộ trùng khoảng hoặc nhận webhook sau đó vẫn hiển thị mỗi giao dịch một lần, cập nhật danh sách và số cần đối soát.
- [x] Đồng bộ thủ công không làm mất tiến độ đồng bộ tự động. Phân biệt người khởi chạy với tác vụ nền trong lịch sử khi có thay đổi.
