# 25: Tổng hợp tiến độ xử lý hủy chuyến

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Quản lý biết lần hủy nào đã giải quyết xong và được cảnh báo khi phát sinh lại nghĩa vụ.

**Blocked by:** [22](./22-customer-cancellation-options.md), [24](./24-cancellation-refund.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 43, 50, 51, 52, 53 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 34, 36, 37, 39 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Đối chiếu số tổng, chờ xử lý, chờ hoàn, đã xử lý và quá hạn với từng đơn trên Dashboard và BFF. Cảnh báo quá hạn không làm đếm trùng đơn.
- [x] Đối chiếu lựa chọn từ website và nhân viên với bốn kết quả cuối theo spec. Chỉ tự chuyển Đã xử lý xong khi mọi đơn xong và không còn chờ hoàn hay giao dịch liên quan cần đối soát.
- [x] Tiền về muộn mở lại tiến độ và cảnh báo đối soát. Sau xác minh, xử lý hoàn hoặc đối chiếu với đơn đã chuyển. Không tự khôi phục chuyến hay đơn.
- [x] Hủy phiếu sai làm phát sinh nghĩa vụ thì mở lại đúng việc. Kiểm tra giao dịch lặp, hoàn lại đủ và lịch sử nhiều lần hủy trên cùng đơn, không hoàn trùng.
