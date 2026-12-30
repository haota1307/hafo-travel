# Xác nhận xóa và bỏ thay đổi

## Mục tiêu và phạm vi

Dùng [ConfirmDialog](../../client/components/shared/confirm-dialog.tsx) cho thao tác xóa bản ghi, xóa khối nội dung tự lưu và bỏ bản nháp trong giao diện.

## Hành vi mong muốn

- Khi xóa, hộp thoại nêu rõ thao tác. Chỉ thực hiện xóa sau khi người dùng xác nhận.
- Khi đóng form tạo hoặc sửa có thay đổi chưa lưu, cho chọn **Tiếp tục chỉnh sửa** hoặc **Bỏ thay đổi**. Áp dụng cho nút Hủy, Đóng, dấu × và phím Esc của khung.
- Rời trình biên tập qua liên kết, đổi ngôn ngữ làm mất dữ liệu đang sửa hoặc tải lại phiên bản ghi đè bản nháp cũng cần xác nhận. Khi tải lại hoặc đóng tab, trình duyệt quản lý cảnh báo.
- Khi chuyển giữa các khối hoặc ngôn ngữ trong trình biên tập hành trình, giữ bản nháp quy định độ tuổi của hành trình cho đến khi lưu hoặc rời trang.
- Khi người dùng đưa dữ liệu về giá trị ban đầu, đóng form ngay. Với bản nháp còn thay đổi, áp dụng cùng xác nhận khi chuyển bản ghi, đổi ngôn ngữ giao diện hoặc đặt lại nội dung email.

## Quyền và contract liên quan

Các thao tác tiếp tục dùng quyền và API của từng màn hình.

## Tiêu chí nghiệm thu

- Mở form rồi đóng ngay sẽ quay về màn hình trước.
- Nhập dữ liệu, yêu cầu thoát rồi chọn tiếp tục chỉnh sửa sẽ giữ dữ liệu và vị trí hiện tại.
- Xác nhận bỏ thay đổi sẽ hoàn thành thao tác thoát đã chọn. Lưu thành công sẽ đi tiếp theo luồng hiện tại.
- Hủy xác nhận xóa sẽ giữ bản ghi. Xác nhận xóa sẽ gọi thao tác xóa tương ứng.
