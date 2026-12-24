# 27: Điều chỉnh giá sau khởi hành

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên có quyền Sửa đơn điều chỉnh giá dịch vụ đã thống nhất với khách trong hoặc sau chuyến.

**Blocked by:** None (can start immediately)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 36, 57, 58 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 43, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Thử trên chi tiết đơn và BFF sau ngày đi, cả khi đã hoàn thành. Chỉ có Sửa điều hành thì không được điều chỉnh. Thiếu lý do hoặc giá trị đơn âm thì từ chối.
- [x] Đơn thu đủ 5 triệu giảm 500.000 đồng vì cắt dịch vụ thì cho hoàn đúng 500.000 đồng qua phiếu hiện có. Phụ thu đã thỏa thuận làm tăng khoản cần thu theo tiền còn giữ.
- [x] Không tự tính khoản tranh chấp vào giá. Lưu người, thời điểm, lý do, số trước và sau. Đọc lại số dư phía khách và nhân viên, giữ nguyên đơn giá gốc, hành trình, số khách và danh sách đoàn.
