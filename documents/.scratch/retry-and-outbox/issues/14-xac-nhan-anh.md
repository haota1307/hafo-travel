# 14: Tra cứu và xác nhận lại ảnh

**What to build:** Người dùng có thể xác nhận lại ảnh đã tải lên khi Cloudinary hoặc Media chậm phản hồi mà không cần chọn và tải lại cùng tệp. [Spec Retry & Outbox](../../../specs/retry-and-outbox.md)

**Blocked by:** [13. Thử lại truy vấn đọc](13-truy-van-doc.md)

**Status:** resolved

- [x] Với ảnh đại diện, hành trình, cài đặt và nội dung website, khi đã tải tệp thành công và biết mã ảnh, thử xác nhận lại bằng cùng mã. Không tự xin phiên upload khác hoặc tải lại tệp khi chỉ bước xác nhận bị gián đoạn.
- [x] Áp dụng giới hạn của 13 khi Booking hoặc Identity tra ảnh qua Media. Tra ảnh Cloudinary hoặc xác nhận lại ảnh chỉ tự thử lại ở một tầng, tối đa hai lần sau lượt đầu, trong thời gian còn lại. Không tự lặp toàn bộ lệnh lưu hồ sơ hay nội dung.
- [x] Ảnh đã sẵn sàng trả đúng kết quả cũ, kể cả hai lượt xác nhận đồng thời. Giữ kiểm tra người tải, định dạng và kích thước. Lỗi dữ liệu hoặc thiếu quyền không tự thử lại.
- [x] Nếu vẫn lỗi sau khi tệp đã tải thành công, giữ mã ảnh để người dùng có thể xác nhận lại mà không phải tải lại. Hình ảnh chỉ được dùng khi Media đã xác nhận.
- [x] Kiểm thử HTTP và tích hợp với phản hồi Cloudinary đến chậm, tạm thời chưa có ảnh, lỗi kéo dài và xác nhận đồng thời. Kiểm tra trên giao diện số lượt tải tệp, mã ảnh và kết quả lưu sau khi phục hồi.
