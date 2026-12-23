# 14: Đính kèm chứng từ hoàn tiền riêng tư

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên có thể lập phiếu kèm nhiều ảnh hoặc PDF và người được cấp quyền có thể mở chứng từ đúng phiếu để đối chiếu.

**Blocked by:** [02](./02-ghi-nhan-hoan-tien-mat-cho-don-da-huy.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 16, 17, 18, 19, 37. Tiêu chí 15, 16, 17, 18, 19 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Cho phép lập phiếu không có tệp. Khi đính kèm, chấp nhận JPG, PNG, WebP và PDF, tối đa 5 tệp, tối đa 10 MB mỗi tệp. Kiểm tra cả khi gửi trực tiếp qua API.
- [x] Từ chối tệp sai định dạng, quá dung lượng hoặc vượt số lượng. Nếu tải hoặc xác nhận tệp lỗi, giữ biểu mẫu, nêu rõ từng tệp lỗi và chờ nhân viên thử lại hoặc chủ động loại tệp lỗi trước khi tiếp tục.
- [x] Chỉ gắn các tệp đã chọn thành công vào đúng phiếu. Lưu người tải và thời điểm của từng tệp. Thử lại không nhân đôi tệp hoặc phiếu. Chỉ người có quyền Xem và Tạo phiếu được xóa chứng từ sau khi xác nhận trên phiếu còn hiệu lực. Ghi nhật ký lần xóa và ngăn truy cập lại tệp.
- [x] Chỉ người có quyền Xem phiếu được xem trước và tải chứng từ. Khi xem từ đơn, kiểm tra thêm quyền xem thông tin thanh toán của đơn. Người thiếu quyền, kể cả khách sở hữu đơn, không lấy được tệp qua đường dẫn trực tiếp.
- [x] Trên trình duyệt, lập phiếu với ảnh và PDF thử, mô phỏng lỗi một tệp, thử lại và mở tệp từ chi tiết phiếu. Đối chiếu cả nội dung tải về và trường hợp bị từ chối qua HTTP.
