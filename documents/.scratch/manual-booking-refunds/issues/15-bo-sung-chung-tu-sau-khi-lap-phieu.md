# 15: Bổ sung chứng từ sau khi lập phiếu

**Spec:** [Ghi nhận hoàn tiền thủ công trên đơn đặt tour](../../../specs/manual-booking-refunds.md)

**What to build:** Nhân viên bổ sung chứng từ cho phiếu còn hiệu lực mà không thay đổi tiền đã ghi nhận. Người đối soát vẫn tra cứu được tệp nếu phiếu bị hủy.

**Blocked by:** [07](./07-huy-phieu-hoan-tien.md), [14](./14-dinh-kem-chung-tu-hoan-tien-rieng-tu.md)

**Status:** resolved

**Đối chiếu spec:** Câu chuyện 17, 18, 19, 20, 35, 37. Tiêu chí 16, 17, 18 tính từ đầu mục Tiêu chí nghiệm thu.

## Tiêu chí nghiệm thu

- [x] Người có quyền Tạo phiếu hoàn bổ sung được tệp cho phiếu còn hiệu lực, kể cả phiếu đã lập không kèm tệp. Người chỉ có quyền Xem được xem và tải xuống nhưng không thể bổ sung.
- [x] Tính chung các tệp đã có và tệp mới. Phiếu có 4 tệp nhận thêm tệp thứ 5, từ chối tệp thứ 6. Giữ giới hạn 10 MB và định dạng cho từng tệp.
- [x] Hiển thị đúng người tải và thời điểm của từng lần bổ sung. Không thay đổi mã, thông tin tài chính, thời điểm thực trả, hạn mức hay công nợ. Không cho xóa tệp đã lưu.
- [x] Khi phiếu bị hủy, vẫn xem và tải được tệp cũ theo quyền, không thể gắn thêm tệp kể cả lúc mở biểu mẫu trước khi hủy.
- [x] Kiểm tra trên trình duyệt và qua BFF từ lúc lập phiếu không có chứng từ, bổ sung sau một lần tải lỗi đến lúc phiếu đã hủy. Đọc lại đúng danh sách tệp và số liệu tài chính.
