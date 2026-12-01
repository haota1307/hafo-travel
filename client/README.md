# Hafo Travel Client

Next.js App Router, React Query, Zod 4, next-intl và bộ UI demo. Dùng cấu trúc root, alias `@/*`, không có `src/`.

## Đăng ký và khôi phục tài khoản

Chọn **Đăng nhập bằng Google** để vào tài khoản đã đăng ký bằng cùng email đã xác minh hoặc tạo tài khoản mới. Nếu dùng Google với địa chỉ ngoài Gmail và Google Workspace, mở email xác nhận trong lần liên kết hoặc tạo tài khoản đầu tiên.

Từ trang `/[locale]/auth/login`, chọn đăng ký hoặc quên mật khẩu. Mở email để hoàn tất thao tác. Đặt `AUTH_PUBLIC_ORIGIN` phía Identity trùng với origin public của Next. Với Google, cấu hình OAuth client loại Web application và thêm origin của Next vào Authorized JavaScript origins. Điền cùng Web client ID vào `NEXT_PUBLIC_GOOGLE_CLIENT_ID` phía client và `GOOGLE_CLIENT_ID` phía Identity trước khi build/chạy. [Cấu hình backend](../server/README.md) · [Hướng dẫn của Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).

## Chạy local

Node.js 26.13.0 LTS và npm đi kèm; kích hoạt Node theo `.nvmrc` ở root trước khi chạy:

```powershell
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Đặt `API_URL=http://localhost:3300/api` trong `.env.local` theo cấu hình backend mẫu. Backend chạy theo [README server](../server/README.md). `NEXT_PUBLIC_API_URL` là fallback tương thích; không đặt secret trong biến public.

- Trang chủ: http://localhost:3000/vi và /en.
- Cụm trang public Hafo Travel: trang chủ, `/experiences`, `/contacts`, 6 hành trình Việt Nam và 2 trang pháp lý dưới mỗi locale, đầy đủ nội dung/metadata tiếng Việt và tiếng Anh. Nút VI/EN ở header giữ trang, query và hash khi đổi ngôn ngữ. `/trai-nghiem` và `/coaches` dưới mỗi locale redirect 308 trực tiếp tới `/experiences` cùng locale. Xem [cấu trúc và cách sửa](documents/public-site/README.md).
- Demo: /vi/template, /en/template.
- Các mẫu trang lỗi tại `/[locale]/template/401`, `/403`, `/404`, `/500` và `/503` dùng chung bố cục với màn hình lỗi của ứng dụng. Dashboard hiển thị thông báo theo lỗi khi kiểm tra phiên hoặc tải danh sách tài khoản.
- Dashboard mở tại `/vi/dashboard` hoặc `/en/dashboard`. Các trang Tài khoản, Vai trò và Phân quyền dùng dữ liệu từ Identity. Trang Nhật ký quản trị dùng dữ liệu từ Audit. Các màn vận hành dùng dữ liệu mẫu; yêu cầu tư vấn và trạng thái nội dung chỉnh thử được lưu trong phiên của tab.
- Locale mặc định vi; URL cũ /template điều hướng theo ngôn ngữ đã chọn.
- Theme, font và layout của demo áp dụng cho cả hai locale. Popup nằm trong phạm vi của template đang mount để giữ style và tương tác khi đổi ngôn ngữ.
- Chỉnh màu, font và bo góc của public và demo tại một chỗ. [app/globals.css](app/globals.css)
- `/api/backend/*` proxy tới BFF `/api/*`. `/api/backend/user/me` trả hồ sơ cơ bản, vai trò hiện tại và quyền hiệu lực của phiên. Xem [hợp đồng phiên](../server/instructions/rbac.md#api-đăng-nhập-và-vòng-đời-phiên).
- Tài khoản nội bộ và Vai trò gửi cột, chiều sắp xếp và locale lên API. Hai bảng dùng danh sách đã sắp xếp để lọc và chia trang trong trình duyệt. [Tham số sắp xếp](../server/instructions/rbac.md#sắp-xếp-danh-sách)
- HTTP wrapper nhận envelope `{ statusCode, message, data, processId, duration }` và unwrap thành `{ status, payload: data }`. Validation backend trả `message: string[]` không có field/path. Nhật ký quản trị lấy số trang và số kết quả từ API để dùng thanh phân trang của dashboard.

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

Các dependency trực tiếp được ghim stable trong package/lockfile: Next 16.4.6, React 19.3.1, TanStack Table 9.3.1, DayPicker 10.0.2 (`@daypicker/react`), Zod 4.6.7 và ESLint 10.14.0. Alias lịch v9 đã bỏ. Compiler TypeScript 7.0.2 cài qua `@typescript/native`, còn alias `typescript` trỏ tới `@typescript/typescript6@6.0.2` để Next, ESLint và test loader có programmatic API.

Ba plugin ESLint mới nhất chưa khai báo peer ESLint 10; mục `overrides` trong `package.json` cho phép các plugin này dùng `eslint` 10.14.0 mà vẫn giữ nguyên các rule. Kiểm tra lint toàn frontend khi nâng dependency. `shadcn` CLI nằm ở devDependencies.

## Phát triển

Đọc [instructions](documents/instructions.md): cấu trúc feature, schema/API/hook, response/error, i18n/navigation và UI. Đọc thêm instructions backend khi thay đổi contract.

- `app/` giữ routing/layout; `features/<domain>/` sở hữu API, query hooks, schema và component nghiệp vụ khi có yêu cầu.
- `components/ui/` là bộ Base UI chuẩn cho tính năng mới. Component tổng hợp dùng chung đặt trong `components/shared/` khi cần.
- `template/` chứa toàn bộ demo, Radix UI, mock và adapter i18n; code ứng dụng không import demo. ESLint kiểm tra ranh giới này.
- `features/public-site/` chứa giao diện public độc lập. Route nằm trong `app/[locale]/(public)` và assets ở `public/public-site/`. Control dùng chung shadcn/Base UI. CSS và portal public nằm trong phạm vi `.public-site`. Sáu retreat dùng một page component và dữ liệu riêng. Form liên hệ chưa kết nối API.
- `cn` và `useIsMobile` dùng chung tại `lib/utils.ts`, `hooks/use-mobile.ts`.
- Frontend dùng formatter Prettier mặc định; luôn dùng dấu ngoặc cho nhánh/vòng lặp và dòng trống giữa các bước xử lý.

Mở `/[locale]/auth/login` để đăng nhập và `/[locale]/account` để xem hồ sơ hoặc đăng xuất. Mỗi trang dashboard có quyền độc lập khớp với đường dẫn sau locale. Ví dụ, `UI:dashboard` mở trang tổng quan và `UI:dashboard/users` mở trang Người dùng. Mở trực tiếp một trang thiếu quyền sẽ chuyển về trang chủ cùng ngôn ngữ. Sau đăng nhập, ứng dụng ưu tiên đường dẫn đã yêu cầu nếu được phép, sau đó đến trang đầu tiên được cấp quyền theo thứ tự menu. Nếu role chưa có quyền UI nào trong dashboard, ứng dụng chuyển về trang chủ.

Trong **Tài khoản → Tài khoản khách hàng**, tra cứu tài khoản khách đã đăng ký theo họ tên hoặc email. Bấm tiêu đề cột để sắp xếp hoặc lọc theo trạng thái. **Thêm khách hàng** gửi lời mời cho khách tự đặt mật khẩu. Menu từng dòng cho phép xem chi tiết, sửa thông tin (họ tên, ngày sinh, số điện thoại, địa chỉ), khóa, mở khóa hoặc gửi lại lời mời đang chờ theo quyền được cấp. Chọn nhiều dòng để xuất CSV, khóa hoặc mở khóa tài khoản. Lựa chọn được giữ khi chuyển trang và xóa khi đổi điều kiện tìm kiếm hoặc lọc. [Module khách hàng](features/customers/components/customers-screen.tsx)

Tại trang **Tài khoản → Nội bộ**, dùng menu `…` ở cuối dòng để xem chi tiết, sửa thông tin (họ tên, ngày sinh, số điện thoại, địa chỉ), đổi vai trò, khóa và mở khóa theo quyền được cấp. Các form chọn vai trò dùng thêm quyền `role.get_all`. Người nhận lời mời mở liên kết `/[locale]/auth/accept-invitation` trong 30 phút và tự đặt mật khẩu. Nếu trang báo chưa xác nhận gửi email, chọn **Gửi lại lời mời** trong menu của tài khoản. [Quyền và contract tài khoản nội bộ](../server/instructions/rbac.md#tài-khoản-nội-bộ).

Tại trang **Vai trò**, người được cấp quyền có thể tạo, sửa và xóa vai trò nghiệp vụ. Nhập tên tiếng Việt và tiếng Anh để ứng dụng hiển thị theo ngôn ngữ đang chọn. Số tài khoản tính mọi hồ sơ được gán, gồm tài khoản đang chờ kích hoạt và bị khóa. Liên kết trong chi tiết mở trang Tài khoản nội bộ đã lọc theo vai trò khi có quyền tra cứu. [Quyền và contract vai trò](../server/instructions/rbac.md#http-api).

Tại trang **Phân quyền**, mỗi hàng là một trang quản trị với các thao tác **Xem**, **Tạo**, **Sửa**, **Xóa** áp dụng cho trang đó. Thay đổi được gửi qua `PATCH /api/role/:id` khi bật hoặc tắt ô. Ô ở đầu cột áp dụng cho tất cả trang hỗ trợ thao tác đó. Quyền **Sửa** ở hàng Tài khoản bao gồm đổi vai trò. Ma trận hiển thị quyền đã cấp và khóa các ô của vai trò hệ thống. Trang Vai trò dùng `UI:dashboard/roles` và trang Phân quyền dùng `UI:dashboard/permissions`.

Tại trang **Nhật ký quản trị** (`/[locale]/dashboard/audit-logs`), lọc theo hành động và khoảng ngày trên lịch. Bấm tiêu đề cột để sắp xếp. Mở **Xem chi tiết** từ menu của dòng để xem các giá trị **Trước** và **Sau**. Trang cần `UI:dashboard/audit-logs` và `audit.get_all`. Khi chạy local, bật Audit cùng BFF và Identity để ghi và tra cứu hoạt động mới. [Cấu hình backend](../server/README.md)

Tại trang **Cài đặt website** (`/[locale]/dashboard/site-settings`), chỉnh nhận diện, liên hệ và SEO. Tải logo, favicon và ảnh chia sẻ lên Media rồi chọn **Lưu thay đổi** để áp dụng vào các trang công khai. Logo và favicon có thể dùng SVG. Favicon cũng hỗ trợ file `.ico`. Hàng **Cài đặt website** trong ma trận phân quyền có ô **Xem** để vào trang và ô **Sửa** để lưu cấu hình và tải ảnh. [Cấu hình backend và quyền cho DB đang dùng](../server/README.md#cấu-hình-và-chạy)

Đặt `API_URL` cho Next server. Đặt `NEXT_PUBLIC_SITE_URL` theo origin của frontend, ví dụ `http://localhost:3000` khi chạy local. Next.js dùng giá trị này cho metadata và kiểm tra origin của yêu cầu ghi. Khi triển khai, đặt origin HTTPS chính thức cho cả lúc build và lúc chạy. Cookie production dùng HttpOnly, Secure và SameSite=Lax. Xem [cách cấp tài khoản và quyền](../server/instructions/rbac.md).

Để chạy kiểm thử xuyên suốt trên stack thử nghiệm, đặt `AUTH_TEST_ORIGIN`, `AUTH_TEST_EMAIL` và `AUTH_TEST_PASSWORD` trong môi trường của process, rồi chạy `node --test test/auth-e2e.test.mjs` từ `client`. Bài test đăng nhập với tài khoản thử, xoay token, thu hồi refresh token và kiểm tra access JWT đã cấp còn dùng được đến khi hết hạn.

Sau khi build client, chạy `node --test test/dashboard-access.test.mjs` để kiểm tra quyền dashboard, truy vấn vai trò qua proxy, luồng xác nhận email Google và route nhận lời mời ở cả hai locale. Bài test tự mở và đóng Next cùng BFF mô phỏng trên cổng loopback tạm thời.

Khi chỉ có BFF và Identity đang chạy, đặt `API_URL` khớp với `GLOBAL_PREFIX` của BFF, build client rồi chạy cùng lệnh với `AUTH_TEST_ORIGIN` để trống. Suite tự mở Next trên một cổng loopback tạm thời và đóng khi hoàn tất.
