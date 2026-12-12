# Hafo Travel Client

Ứng dụng Next.js gồm cụm trang public, dashboard và template. [Quy ước phát triển frontend](../documents/frontend.md) · [Tài liệu cụm public](documents/public-site/README.md)

## Chạy local

Dùng Node.js theo `engines` trong [package.json](package.json). Chạy từ thư mục `client`.

```powershell
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Đặt `API_URL=http://localhost:3300/api` trong `.env.local` theo cấu hình backend mẫu. Backend chạy theo [README server](../server/README.md). `NEXT_PUBLIC_API_URL` là fallback tương thích; không đặt secret trong biến public.

Trang chủ ở `/vi` hoặc `/en`, dashboard ở `/vi/dashboard`, trang đăng nhập ở `/vi/auth/login` và demo ở `/vi/template`. Các route đều hỗ trợ hai locale.

Trang `/vi/contacts` tiếp nhận yêu cầu tư vấn. Trang `/vi/dashboard/inquiries` quản lý yêu cầu đã lưu, người phụ trách và ngày hẹn. Chuẩn bị Booking và quyền quản trị theo [hướng dẫn backend](../server/README.md#yêu-cầu-tư-vấn).

Next chạy bằng Node lấy IP từ kết nối HTTP để gửi sang BFF. Khi có reverse proxy đứng trước Next, đặt `TRUSTED_INGRESS_IPS` thành danh sách IP của các proxy, cách nhau bằng dấu phẩy. Mỗi proxy phải ghi đè hoặc nối IP của kết nối trực tiếp vào cuối `X-Forwarded-For`. Next đọc chuỗi từ phải sang trái đến địa chỉ đầu tiên ngoài danh sách. Để trống khi trình duyệt kết nối trực tiếp tới Next.

## Cấu hình xác thực

Từ trang `/[locale]/auth/login`, chọn đăng ký hoặc quên mật khẩu. Mở email để hoàn tất thao tác. Đặt `AUTH_PUBLIC_ORIGIN` phía Identity trùng với origin public của Next. Với Google, cấu hình OAuth client loại Web application và thêm origin của Next vào Authorized JavaScript origins. Điền cùng Web client ID vào `NEXT_PUBLIC_GOOGLE_CLIENT_ID` phía client và `GOOGLE_CLIENT_ID` phía Identity trước khi build/chạy. [Cấu hình backend](../server/README.md) · [Hướng dẫn của Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).

Đặt `API_URL` cho Next server. Đặt `NEXT_PUBLIC_SITE_URL` theo origin của frontend, ví dụ `http://localhost:3000` khi chạy local. Next.js dùng giá trị này cho metadata và kiểm tra origin của yêu cầu ghi. Khi triển khai, đặt origin HTTPS chính thức cho cả lúc build và lúc chạy. Cookie production dùng HttpOnly, Secure và SameSite=Lax. [Khởi tạo tài khoản](../server/README.md#khởi-tạo-tài-khoản) · [Luồng phiên và phân quyền](../documents/flows/auth-rbac.md)

## Kiểm tra

```powershell
npm run lint
npm run typecheck
npm run format
npm run format:check
npm run build
npm run test:base
npm start
```

Test base dùng Node test runner và fixture HTTP/messages, gồm cấu trúc bản dịch public, ICU/rich text, dữ liệu retreat/trải nghiệm theo locale và hành vi sort/filter/pagination/faceting/selection của bảng demo; không cần database. Dừng server tự bật sau khi kiểm tra. Build không chứng minh giao diện hoặc tương tác browser đúng.

Để chạy kiểm thử xuyên suốt trên stack thử nghiệm, đặt `AUTH_TEST_ORIGIN`, `AUTH_TEST_EMAIL` và `AUTH_TEST_PASSWORD` trong môi trường của process, rồi chạy `node --test test/auth-e2e.test.mjs` từ `client`. Bài test đăng nhập với tài khoản thử, xoay token, thu hồi refresh token và kiểm tra access JWT đã cấp còn dùng được đến khi hết hạn.

Sau khi build client, chạy `node --test test/dashboard-access.test.mjs` để kiểm tra quyền dashboard, truy vấn vai trò qua proxy, luồng xác nhận email Google và route nhận lời mời ở cả hai locale. Bài test tự mở và đóng Next cùng BFF mô phỏng trên cổng loopback tạm thời.

Khi chỉ có BFF và Identity đang chạy, đặt `API_URL` khớp với `GLOBAL_PREFIX` của BFF, build client rồi chạy cùng lệnh với `AUTH_TEST_ORIGIN` để trống. Suite tự mở Next trên một cổng loopback tạm thời và đóng khi hoàn tất.

Kiểm thử trình duyệt cho danh sách lời mời và gửi lại email đăng ký hoặc đặt lại mật khẩu cần Google Chrome và gói Playwright. Đặt `PLAYWRIGHT_MODULE` là tên gói Playwright có thể resolve hoặc đường dẫn tới bản cài của máy, rồi chạy `node --test test/account-invitations.test.mjs` từ `client`. Suite tự chạy Next với BFF mô phỏng và bỏ qua khi biến này chưa được đặt.
