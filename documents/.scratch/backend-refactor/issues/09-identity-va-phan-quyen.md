# 09: Identity và phân quyền

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Khách và nhân viên đăng nhập, quản lý hồ sơ và sử dụng đúng quyền được cấp. Nhân viên quản trị xem, cập nhật tài khoản và vai trò với cùng phạm vi truy cập như trước.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Rút gọn kiểm tra hồ sơ bị lặp sau khi đối chiếu DTO với các bên gọi Identity. Tách điều kiện cấp quyền khỏi truy vấn vai trò và giữ nguyên cách xử lý phiên.
- [x] So sánh đăng nhập, đăng nhập Google, làm mới phiên và đăng xuất qua BFF bằng các bộ test hiện có. Giữ mã lỗi, dữ liệu phản hồi và thời điểm thay đổi quyền có hiệu lực.
- [x] Đối chiếu cập nhật hồ sơ của chính mình với thao tác quản trị tài khoản. Kiểm tra tên, số điện thoại, email, trường không được phép và trường để trống, bao gồm lỗi do Identity trả về.
- [x] Kiểm tra cấp và thu hồi quyền xem, quyền thao tác phụ thuộc và quyền dùng chung giữa các trang. So sánh yêu cầu thiếu quyền, phiên hiện tại và phiên đã làm mới.
- [x] Rà truy vấn danh sách tài khoản, thao tác hàng loạt và lời mời. Giữ phân trang, thứ tự, kết quả từng nhóm, phạm vi dữ liệu trả về và việc ghi yêu cầu gửi email trong giao dịch.

## Kết quả kiểm tra

94/94 ca qua BFF với MongoDB và Kafka đạt, gồm hồ sơ tự sửa, quản trị, gọi gRPC trực tiếp, lời mời, phiên và quyền. Hai ca riêng về quyền cũng đạt. Đã tái hiện 4 ca nhật ký phiên hết thời gian chờ trước khi sửa đồng hồ fixture lời mời, giữ thứ tự chạy và các khẳng định. Typecheck của Identity đạt.
