# 10: Đổi chuyến và đồng bộ chênh lệch giá

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** BookingDepartureChangeSaga giữ mã đơn và lịch sử thu tiền khi chuyển chỗ. Khách và nhân viên thấy đúng số tiền còn phải thu hoặc phải hoàn sau khi đồng bộ giá mới.

**Blocked by:** 01

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 17, 19, 20, 21, 22 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 18, 19, 20, 28 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Gửi đề nghị đổi chưa chuyển chỗ. Khi lưu quyết định, kiểm tra lại điều kiện, hành khách, giá và số chỗ. Nếu chuyến đích đã đầy thì giữ nguyên chuyến, chỗ và giá cũ.
- [x] Gửi hai yêu cầu đổi cạnh tranh trên cùng trạng thái đơn qua BFF. Chỉ một lần đổi thành công. Chuyển chỗ và cập nhật giá cùng giao dịch, giữ mã đơn và lịch sử tiền.
- [x] Khi số tiền còn giữ là 5 triệu đồng, đổi sang chuyến giá 7, 5 hoặc 4 triệu lần lượt cho kết quả còn thu 2 triệu, không chênh lệch hoặc chờ hoàn 1 triệu.
- [x] Gián đoạn Payment sau khi đổi. Không cho tạo yêu cầu thu theo giá cũ. Sau phục hồi, đồng bộ giá mới đúng một lần mà không chuyển lại chỗ. Loại bỏ tác vụ đồng bộ trùng của luồng đổi chuyến.
- [x] Kiểm tra số chỗ, đơn và công nợ qua BFF. Saga hoàn tất sau đồng bộ, không chờ thực thu hoặc thực hoàn. Nếu hết lượt đồng bộ vẫn giữ chuyến mới và chuyển sang chờ can thiệp.
