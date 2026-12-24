# 29: Bàn giao công nợ khách hàng

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Nhân viên bàn giao các khoản phải thu, hoàn và đối soát theo đơn, theo dõi tiến độ từ giao dịch thực tế.

**Blocked by:** [27](./27-adjust-price-after-departure.md), [28](./28-handover-tasks.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 57, 58, 59, 64 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 42, 43, 44, 47 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Hiện số đơn còn nợ, tổng phải thu và khoản hoàn riêng, liên kết tới đơn, phiếu hoặc giao dịch theo quyền. Hai đơn còn thiếu 3 và 5 triệu hiển thị tổng 8 triệu và có hạn thu riêng.
- [x] Cho bàn giao nợ, hoàn đã thống nhất và giao dịch cần đối soát. Khách báo đã chuyển chưa xác minh thì giữ số thu cũ. Phụ thu tranh chấp chỉ là việc cần giải quyết.
- [x] Đọc lại sau điều chỉnh giá hoặc thu, hoàn từng phần. Chỉ tự đóng khi đủ tiền hoặc đối soát xong. Không được đóng tay thay kết quả giao dịch.
- [x] Hủy phiếu thu hoặc hoàn làm phát sinh nghĩa vụ thì tự mở lại đúng việc. Thử nhận lặp kết quả qua luồng thanh toán, kiểm tra Dashboard và BFF không nhân đôi việc, không đổi trạng thái chuyến.
