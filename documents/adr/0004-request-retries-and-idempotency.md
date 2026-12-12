# Thử lại yêu cầu và chống tạo dữ liệu trùng

Khi mất phản hồi, thao tác tạo mới có thể đã hoàn tất. Mỗi thao tác tạo phiếu tư vấn từ trang công khai hoặc dashboard, tạo hành trình, lịch khởi hành hay trang nội dung sẽ có một khóa chống trùng (idempotency key). Các lần thử lại của cùng thao tác dùng lại khóa đó để hệ thống nhận ra kết quả đã lưu. Hai thao tác độc lập dùng hai khóa khác nhau dù nội dung giống nhau.

Service sở hữu nghiệp vụ ghi khóa, kết quả và dữ liệu tạo mới trong cùng giao dịch. Booking lưu trong PostgreSQL đối với phiếu tư vấn, hành trình và lịch khởi hành. Identity lưu trong MongoDB đối với trang nội dung. Nhờ vậy, mất phản hồi sau khi giao dịch hoàn tất vẫn cho phép tra lại kết quả. Redis ở BFF tiếp tục giới hạn lượt gửi mới theo IP.

Khóa quản trị chỉ có ý nghĩa trong phạm vi người dùng và nghiệp vụ. Hệ thống kiểm tra quyền trước khi trả lại kết quả. Với phiếu công khai, hệ thống đối chiếu khóa ngẫu nhiên khó đoán, nghiệp vụ và nội dung yêu cầu. Trình duyệt chỉ giữ khóa của thao tác chưa rõ kết quả trong `sessionStorage` để có thể thử lại sau khi tải lại cùng tab mà không lưu dữ liệu biểu mẫu.

Chỉ một tầng chịu trách nhiệm tự thử lại khi gặp lỗi tạm thời để tránh nhân số lượt gọi qua nhiều tầng. Bốn nghiệp vụ tạo mới được bảo vệ bằng khóa có thể tự thử lại một lần. Truy vấn đọc dữ liệu, tra cứu ảnh, kiểm tra nhân viên phụ trách và xác nhận lại ảnh bằng cùng `mediaId` có giới hạn riêng theo thời gian còn lại của yêu cầu.

[Chính sách thử lại và chống trùng](../specs/retry-and-outbox.md) quy định số lần thử, thời hạn lưu khóa và kết quả trả về khi nhận lại một yêu cầu.
