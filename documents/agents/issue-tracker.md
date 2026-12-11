# Theo dõi spec và ticket bằng Markdown

- `to-spec` cập nhật spec đã có hoặc tạo `documents/specs/<ten-tinh-nang>.md` theo [mẫu spec](../specs/TEMPLATE.md). Dùng đường dẫn này làm tham chiếu khi đọc, triển khai hoặc review spec.
- `to-tickets` lưu mỗi ticket vào `documents/.scratch/<ten-tinh-nang>/issues/<NN>-<ten-ticket>.md`. Dùng cùng tên tính năng với tên file spec. Đánh số theo thứ tự phụ thuộc, bắt đầu từ `01` cho tính năng mới hoặc tiếp tục sau số lớn nhất đã dùng.
- Trong mỗi ticket, dẫn link về spec, ghi `Blocked by` với số các ticket cần hoàn tất trước, `Status` theo [bảng nhãn triage](triage-labels.md), và tiêu chí nghiệm thu có thể kiểm chứng. Ticket đã chốt và có thể giao cho agent dùng `ready-for-agent`.
- Khi tra ticket theo số, dùng thư mục của tính năng đang xử lý. Nếu chưa xác định được tính năng, dùng đường dẫn đầy đủ để chọn đúng ticket.
- Khi các tiêu chí nghiệm thu của ticket đã được xác nhận, đánh dấu các mục tương ứng và đặt `Status` thành `resolved`. Ticket phụ thuộc có thể bắt đầu khi mọi ticket trong `Blocked by` đã `resolved`.
