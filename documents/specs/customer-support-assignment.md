# Phân công nhân viên hỗ trợ khách hàng

## Mục tiêu và phạm vi

Người quản trị tài khoản khách hàng có thể xem và phân công một nhân viên nội bộ hỗ trợ mỗi khách hàng.

## Hành vi mong muốn

- Danh sách tài khoản khách hàng hiển thị cột **Nhân viên hỗ trợ** sau **Số điện thoại**. Khách hàng chưa được phân công hiển thị `—`.
- Bấm vào tên nhân viên hỗ trợ để chuyển đến trang **Tài khoản nội bộ** và mở ngay bảng chi tiết của nhân viên đó. Khi thiếu quyền truy cập trang hoặc quyền xem chi tiết, tên hiển thị dưới dạng văn bản.
- Form **Sửa thông tin** có combobox tìm theo tên nhân viên. Có thể chọn một nhân viên nội bộ đã kích hoạt, có vai trò đang hoạt động và không bị khóa, hoặc chọn **Chưa phân công** để bỏ phân công.
- Form hiển thị phân công hiện tại khi mở lại. Phân công được giữ khi nhân viên mất điều kiện nhận phân công. Nếu tài khoản nhân viên đã bị xóa, hiển thị **Không còn khả dụng** và vẫn cho phép đổi hoặc bỏ phân công.
- Lưu phân công cùng những trường hồ sơ thay đổi. Nếu phân công bị từ chối, giữ dữ liệu hiện có và giữ form để người dùng sửa lại.

## Quyền và contract liên quan

- `customer.get_all` đọc phân công qua danh sách và chi tiết khách hàng. `customer.update` đọc danh sách lựa chọn và lưu phân công. Danh sách lựa chọn chỉ trả mã và họ tên nhân viên.
- `PATCH /user/customers/:userId` nhận `supportStaffId` tùy chọn. Chuỗi rỗng bỏ phân công. Bỏ qua trường này giữ nguyên phân công hiện tại.
- Phân công được lưu trên tài khoản khách hàng bằng mã người dùng và ghi qua luồng nhật ký sửa thông tin hiện có.

## Tiêu chí nghiệm thu

- [ ] Khách hàng chưa phân công hiển thị `—` trong cột **Nhân viên hỗ trợ**.
- [ ] Sau khi chọn nhân viên và lưu, cột hiển thị họ tên đã chọn và combobox giữ lựa chọn khi mở lại.
- [ ] Người có quyền truy cập trang **Tài khoản nội bộ** và quyền `user.get_by_id` có thể bấm vào tên nhân viên để mở đúng chi tiết. Người thiếu một trong hai quyền vẫn xem được tên dưới dạng văn bản.
- [ ] Chọn **Chưa phân công** và lưu sẽ xóa phân công. Sửa riêng một trường hồ sơ sẽ giữ phân công hiện tại.
- [ ] Tài khoản ngoài danh sách đủ điều kiện bị từ chối khi gửi lên API. Người chỉ có quyền đọc xem được cột phân công.
- [ ] Phân công có thể được đổi hoặc bỏ khi người đang được phân công đã bị khóa hoặc bị xóa.
