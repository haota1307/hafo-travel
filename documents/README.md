# Kiến trúc hệ thống

Trình duyệt vào ứng dụng Next.js. Next chuyển các yêu cầu API của ứng dụng tới BFF qua HTTP. BFF kiểm tra quyền ở các endpoint được bảo vệ và gọi service sở hữu nghiệp vụ qua gRPC.

```mermaid
flowchart LR
    Web[Trình duyệt] --> Next[Next.js]
    Next -->|HTTP| BFF
    BFF -->|Hồ sơ, vai trò, cài đặt| Identity
    BFF -->|Tiếp nhận và quản lý yêu cầu tư vấn| Booking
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

Booking lưu yêu cầu từ trang Liên hệ và dashboard trong PostgreSQL. Quy trình đặt tour và thanh toán vẫn ở giai đoạn thiết kế. Theo thiết kế này, AI Agent tra tour và chỗ từ Booking. Khi khách xác nhận, Booking giữ chỗ và yêu cầu Payment thu tiền. Payment phát kết quả qua Kafka để Booking xác nhận đơn và Notification gửi thông báo.
