# 20: Thông báo hủy chuyến

**Spec:** [Điều hành chuyến](../../../specs/departure-operations.md)

**What to build:** Người đặt nhận hướng dẫn đúng với đơn của mình. Nhân viên biết đơn nào cần liên hệ trực tiếp.

**Blocked by:** [19](./19-cancel-affected-bookings.md)

**Status:** resolved

Đối chiếu [nhu cầu người dùng](../../../specs/departure-operations.md#nhu-cầu-người-dùng) số 39, 42, 46, 47 và [tiêu chí nghiệm thu](../../../specs/departure-operations.md#tiêu-chí-nghiệm-thu) số 33, 34, 38 tính từ đầu danh sách trong spec.

## Tiêu chí nghiệm thu

- [x] Kiểm tra đầu ra email thử nghiệm. Mỗi đơn một thư dù trùng địa chỉ, gộp kết quả yêu cầu được giải quyết khi hủy. Báo riêng cho khách bị từ chối đổi đến rằng lịch gốc được giữ.
- [x] Nêu tour, ngày, mã đơn, giải thích, liên hệ và hướng dẫn đặt lại, đổi, hủy hoặc nhận hoàn đúng trường hợp. Có liên kết chi tiết cho đơn thuộc tài khoản.
- [x] Ưu tiên email liên hệ rồi tới email chủ đơn. Không lộ số tiền cho email khác chủ đơn, không lộ ghi chú hoặc cấp quyền xem qua địa chỉ email.
- [x] Thiếu email hoặc gửi lỗi hiện trên Dashboard và lịch sử qua BFF, không đảo kết quả hủy. Gửi lại hàng loạt thư lỗi theo quyền Sửa sau khi kiểm tra lại, không gửi trùng thư thành công hay nhắc lịch cũ.
