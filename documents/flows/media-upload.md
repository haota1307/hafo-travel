# Upload media

Trình duyệt gửi file trực tiếp tới Cloudinary. Media sở hữu hồ sơ ảnh và xác nhận ảnh đã sẵn sàng. Feature sử dụng ảnh lưu liên kết với nghiệp vụ của mình.

| Bước                 | Bên xử lý                               | Kết quả                                                                                                                                                                        |
| -------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Xin chữ ký        | Browser → Next → BFF → Media            | BFF kiểm tra quyền upload. Media tạo phiên `pending` gắn với người dùng và trả `mediaId`, URL cùng các trường form đã ký.                                                      |
| 2. Gửi file          | Browser → Cloudinary                    | Browser gửi file cùng các trường đã ký bằng `FormData`, bỏ credential của ứng dụng khỏi request này.                                                                           |
| 3. Xác nhận          | Browser → Next → BFF → Media            | Media kiểm tra chủ phiên, đối chiếu ảnh tại Cloudinary rồi đánh dấu `ready`. Nếu file đã tải nhưng bước xác nhận bị gián đoạn, client có thể xác nhận lại bằng cùng `mediaId`. |
| 4. Gắn vào nghiệp vụ | Ví dụ, Identity khi lưu cài đặt website | Form gửi ID ảnh và phiên bản cấu hình đang sửa. Identity tra ảnh mới qua Media, kiểm tra định dạng theo vị trí dùng và lưu cấu hình theo phiên bản.                            |

Trong sheet Thông tin tài khoản và sheet nhân viên, ảnh đại diện JPEG, PNG hoặc WebP được xem trước tại máy. Khi lưu, dashboard xin chữ ký qua `POST /media/avatar/uploads`, tải ảnh lên Cloudinary rồi gửi `avatarMediaId` kèm các thay đổi hồ sơ. Identity yêu cầu Media xác nhận ảnh theo ID người dùng trong phiên trước khi lưu ảnh vào hồ sơ. Khi đổi ảnh cho nhân viên khác, BFF yêu cầu quyền `user.update` và dùng ID nhân viên trên đường dẫn làm hồ sơ đích. Media vẫn xác nhận ảnh theo người đã tải lên. Khi gỡ ảnh, form gửi `avatarMediaId` là chuỗi rỗng. Identity bỏ trường avatar khỏi hồ sơ và giữ tài nguyên trong Media.

Khi sửa quá trình tải file, bắt đầu ở [API client](../../client/features/media/media.api.ts), [controller của BFF](../../server/apps/bff/src/app/modules/media/controllers/media.controller.ts) và [MediaService](../../server/apps/media/src/app/modules/media/services/media.service.ts). Khi sửa cách website dùng ảnh, xem [SiteSettingsService](../../server/apps/identity/src/app/modules/site-settings/services/site-settings.service.ts).
