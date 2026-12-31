# 08: Công việc sau chuyến

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Khi kết thúc chuyến, nhân viên bàn giao công việc, cập nhật người phụ trách, nộp chứng từ và quyết toán. Người được giao nhận đúng lời nhắc cho từng mốc.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Tách điều kiện phân công, quyền xác nhận chi phí, số tiền và kiểm tra chứng từ khỏi thao tác lưu. Giữ nguyên thứ tự từ chối khi đồng thời sai quyền, phiên bản hoặc dữ liệu.
- [x] Đối chiếu giao việc, chuyển người phụ trách và hoàn tất với chứng từ hợp lệ, sai loại, vượt dung lượng và phiếu thu đã hủy. Đọc lại công việc, chứng từ được phép xem và kết quả quyết toán.
- [x] Đưa truy vấn chọn và khóa công việc cần nhắc cùng truy vấn cập nhật mốc về repository. Giữ việc ghi thông báo vào hàng đợi trong cùng giao dịch. Nếu ghi thất bại, mốc nhắc không tăng.
- [x] Với đồng hồ thử nghiệm, đối chiếu người nhận, số thông báo và mức ưu tiên khi sắp đến hạn, đến hạn, quá hạn và sau hoàn tất. Khi hai tiến trình chạy đồng thời, cùng công việc không bị nhắc trùng cho một mốc.

## Kết quả kiểm tra

17/17 ca `departure-readiness-http` qua BFF với PostgreSQL và Kafka đạt trước và sau khi tách quy tắc. Đã kiểm tra quyền, chuyển việc, chứng từ, các mốc nhắc, hai worker cùng chạy và hoàn tác mốc khi ghi hàng đợi lỗi. Sau chỉnh kiểu dữ liệu đã chạy lại 3 ca liên quan, Prettier và ESLint đạt.
