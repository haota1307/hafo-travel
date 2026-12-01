# Kiến trúc hệ thống

Trình duyệt vào ứng dụng Next.js. Next chuyển các yêu cầu API của ứng dụng tới BFF qua HTTP. BFF kiểm tra quyền ở các endpoint được bảo vệ và gọi service sở hữu nghiệp vụ qua gRPC.

```mermaid
flowchart LR
    Web[Trình duyệt] --> Next[Next.js]
    Next -->|HTTP| BFF
    BFF -->|Hồ sơ, vai trò, cài đặt| Identity
    BFF -->|Tra nhật ký| Audit
    BFF -->|Cấp và xác nhận upload| Media
    Identity -->|Gửi sự kiện quản trị từ outbox| Audit
    Identity -->|Tra ảnh khi lưu cài đặt| Media
    Identity -->|Gửi email tài khoản| Notification
    Notification --> Resend
    Web -->|Gửi file theo chữ ký| Cloudinary
    Media -->|Đối chiếu ảnh| Cloudinary
```

| Công việc                                 | Nơi bắt đầu                                                                 |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| Route, UI, i18n, form hoặc gọi API        | [Frontend](frontend.md)                                                     |
| Endpoint, service, contract hoặc dữ liệu  | [Backend](backend.md)                                                       |
| Phiên đăng nhập, quyền trang và quyền API | [Xác thực và RBAC](flows/auth-rbac.md)                                      |
| Tải ảnh và gắn ảnh vào nghiệp vụ          | [Upload media](flows/media-upload.md)                                       |
| Giao diện, nội dung và ảnh của cụm public | [Tài liệu public site](../client/documents/public-site/README.md)           |
| Cấu hình, chạy và kiểm tra local          | [README client](../client/README.md) · [README server](../server/README.md) |

**Thiết kế dự kiến.** Booking, Payment và AI Agent hiện có khung module. Theo thiết kế, AI Agent tra tour và chỗ từ Booking. Khi khách xác nhận, Booking giữ chỗ và yêu cầu Payment thu tiền. Payment phát kết quả qua Kafka để Booking xác nhận đơn và Notification gửi thông báo. Luồng này chưa được nối trong ứng dụng.
