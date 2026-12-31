# 05: Tạo đơn và giữ chỗ

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Khách đặt tour từ giỏ hàng và nhân viên tạo Đơn đặt tour. Hạn giữ chỗ, số chỗ, lịch sử và kết quả gửi lại yêu cầu phải nhất quán khi tạo đơn, gia hạn hoặc hết hạn.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Đối chiếu luồng checkout của khách và tạo đơn của nhân viên, gồm trường hợp gửi lại cùng khóa sau khi mất phản hồi. Đọc lại số đơn, giá, hành khách, số chỗ và lịch sử.
- [x] Lần theo từng bên gọi trước khi bỏ kiểm tra hạn bị lặp. Tạo đơn có thể dùng hạn mặc định, gia hạn phải có hạn mới. Cả hai luồng từ chối thời điểm thiếu múi giờ và giữ nguyên lỗi riêng của từng luồng.
- [x] Với đơn đủ điều kiện, đối chiếu hạn bằng hạn cũ, hạn mới muộn hơn, mốc 23:59 giờ Việt Nam ngày trước khởi hành và sau mốc một giây. Kiểm tra cả khi nhân viên thiếu quyền.
- [x] Khi hết hạn trùng với thao tác của nhân viên, kiểm tra trạng thái cuối, lịch sử và số chỗ được trả đúng một lần theo kết quả xử lý. Khi ghi lịch sử thất bại, kiểm tra đơn và chỗ được hoàn tác cùng nhau.
- [x] Tách phần điều phối tạo đơn và giữ chỗ khỏi truy vấn. Giữ nguyên thứ tự khóa, ghi dữ liệu, chống tạo trùng và phát sự kiện.

## Kết quả kiểm tra

Trước và sau thay đổi, 28/28 ca HTTP tạo đơn của nhân viên và khách, xác nhận và gia hạn đều đạt. Đối chiếu hạn bị bỏ trống, thiếu múi giờ, bằng hạn cũ, đúng giới hạn và vượt một giây, cả trường hợp gửi lại yêu cầu, tranh chấp với hết hạn và hoàn tác. Giữ kiểm tra định dạng trong Booking vì DTO tạo đơn chỉ kiểm tra ngày ISO và RPC nhận chuỗi.
