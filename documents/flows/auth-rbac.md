# Xác thực và RBAC

## Đăng nhập và dùng phiên

1. Trình duyệt gửi thông tin đăng nhập tới Next. Next gọi BFF, BFF chuyển tới Identity. Identity xác thực tài khoản, cấp access JWT và refresh JWT bằng hai khóa riêng. Next giữ token trong cookie HttpOnly. [Route auth của Next](../../client/app/api/auth/%5Baction%5D/route.ts)
2. Khi trình duyệt gọi API qua proxy của Next, Next đọc access cookie và gửi bearer token tới BFF. BFF xác minh token và đọc quyền hiệu lực của role hiện tại qua cache Redis. Identity sở hữu hồ sơ và phiên trong MongoDB. [Proxy](../../client/app/api/backend/%5B%5B...path%5D%5D/route.ts) · [UserGuard](../../server/libs/guards/src/lib/user.guard.ts)
3. Khi gia hạn, Identity xoay refresh token trong phiên và Next cập nhật cookie. Đăng xuất thu hồi phiên refresh tương ứng. Với đăng ký, khôi phục mật khẩu hoặc Google, bắt đầu ở module tài khoản của Identity. [AuthService](../../server/apps/identity/src/app/modules/auth/services/auth.service.ts) · [AccountService](../../server/apps/identity/src/app/modules/auth/services/account.service.ts)

## Quyền trang và quyền thao tác

- **Trang dashboard.** Route truyền đích cụ thể vào `PageAccess`. Next lấy hồ sơ và quyền từ `GET /user/me`, dùng chung kết quả trong request hiện tại. Menu và điều hướng dựa trên các đích được phép. [PageAccess](../../client/features/auth/components/page-access.tsx) · [Đọc phiên](../../client/features/auth/auth.server.ts)
- **Hồ sơ cá nhân trên dashboard.** Menu tài khoản đọc và lưu qua `GET/PATCH /user/internal/me/profile`. BFF lấy ID từ phiên đã xác thực. Identity dùng cùng quy trình kiểm tra, lưu và ghi nhật ký như khi chỉnh hồ sơ nội bộ.
- **Endpoint.** BFF kiểm tra quyền thao tác khai báo tại controller. Một role có nhiều quyền, mỗi user được gán đúng một role. Khi endpoint yêu cầu nhiều quyền, người gọi phải có đủ. [PermissionGuard](../../server/libs/guards/src/lib/permissions.guard.ts) · [Controller mẫu](../../server/apps/bff/src/app/modules/role/controllers/role.controller.ts)
- **Đổi quyền.** Khi ghi role hoặc đổi role của user, Identity cập nhật cache phân quyền để request sau dùng quyền mới. Khi thêm quyền, đối chiếu enum, endpoint, ma trận trên client và cách cấp quyền cho role hiện có. [Danh mục quyền](../../server/libs/constants/src/lib/enum/role.enum.ts) · [Cache phân quyền](../../server/libs/configuration/src/lib/authorization-cache.config.ts) · [Ma trận trên client](../../client/features/roles/role-permissions.ts)

Thiết lập hai khóa ký, seed role và cấp tài khoản quản trị được mô tả trong [README server](../../server/README.md#khởi-tạo-tài-khoản).
