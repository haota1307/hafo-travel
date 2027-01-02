# Frontend

Route ở `client/app/[locale]/` chọn layout, kiểm tra quyền trang dashboard và gắn màn hình. Màn hình, form và dữ liệu nghiệp vụ nằm cùng nhau ở `client/features/<domain>/`. Alias `@/` trỏ về `client/`.

## Từ route đến thao tác trên màn hình

Khi sửa trang Vai trò, bắt đầu ở [route](../client/app/%5Blocale%5D/dashboard/roles/page.tsx) để xem điều kiện truy cập. Sau đó tìm nơi sở hữu hành vi cần đổi.

- [Màn hình](../client/features/roles/components/roles-screen.tsx) nhận thông tin người dùng và quyền, đọc URL và điều phối thao tác mở chi tiết, tạo, sửa hoặc xóa.
- [Bảng](../client/features/roles/components/roles-table.tsx) gọi hook lấy danh sách theo trạng thái bảng và quản lý chọn dòng. Khi đổi tiêu đề, cách hiển thị ô hoặc khả năng sắp xếp, sửa [cấu hình cột](../client/features/roles/components/roles-columns.tsx). Khi đổi thao tác trên một dòng hoặc hộp thoại xác nhận, sửa [menu và các hộp thoại](../client/features/roles/components/role-actions.tsx).
- [Khung chi tiết](../client/features/roles/components/role-sheet.tsx) điều phối chế độ xem và sửa. [Form](../client/features/roles/components/role-form.tsx) quản lý giá trị nhập và kiểm tra dữ liệu với React Hook Form và Zod.

Đặt tên theo đối tượng và nhiệm vụ như `RolesTable`, `RoleForm`, `useCatalogSheet`. Dùng hàm thuần như [getRoleName](../client/features/roles/roles-ui.ts) khi kết quả chỉ phụ thuộc đầu vào. Tính giá trị suy ra ngay khi render, tránh thêm state và effect để đồng bộ.

Trong Danh mục, [useCatalogSheet](../client/features/catalogs/use-catalog-sheet.ts) giữ trạng thái mở, tạo, xem, sửa và chọn bản ghi chờ xác nhận xóa. Ba màn hình [Điểm đến](../client/features/catalogs/components/destinations-screen.tsx), [Điểm tập trung](../client/features/catalogs/components/meeting-points-screen.tsx) và [Chính sách độ tuổi](../client/features/catalogs/components/age-policies-screen.tsx) tự kiểm tra quyền, chọn nội dung xác nhận, gọi mutation và xử lý lỗi. Khi thay đổi cách đóng khung chung, sửa hook. Khi thay đổi thông báo xóa Điểm đến, sửa riêng màn hình đó.

## Phạm vi dùng chung và import

Giữ các phần ngắn thường thay đổi cùng nhau trong một file. Tách khi có trách nhiệm độc lập, logic khiến JSX khó đọc hoặc nhiều nơi cần cùng hành vi. Ưu tiên dùng chung trong feature. Nếu chỉ giống giao diện, chia sẻ phần hiển thị và truyền dữ liệu, callback từ từng màn hình. Tránh tạo component cần nhiều cờ để xử lý từng nghiệp vụ.

Dùng `features/dashboard` cho UI quản trị và `features/public-site` cho UI website. Khi nhiều feature cùng cần một hành vi, ưu tiên API công khai của feature sở hữu hoặc chuyển phần độc lập vào tầng chung. Tránh lấy trực tiếp cột, menu hay state riêng của màn hình khác.

Chạy `npm run lint` trong `client/` để kiểm tra import thừa và các ranh giới sau trên mã TypeScript.

- Feature không import route từ `app/`.
- `lib/`, `hooks/`, `components/shared/` và `components/ui/` không import route hoặc feature.
- Component tổng hợp trong `components/shared/` dùng được primitive trong `components/ui/`. ESLint chặn chiều ngược lại.

## Mẫu module gọi API

```text
page → screen / form → query hook → feature API → lib/http → BFF (qua Next proxy khi gọi từ browser)
```

| Khi sửa                   | Trách nhiệm                                                                                                     | Mẫu trong module Vai trò                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Màn hình                  | Gọi hook, hiển thị trạng thái tải/lỗi và xử lý tương tác                                                        | [roles-screen.tsx](../client/features/roles/components/roles-screen.tsx)                 |
| Request, response và form | Dùng Zod để mô tả dữ liệu và suy ra type theo contract                                                          | [roles.schema.ts](../client/features/roles/roles.schema.ts)                              |
| Cách gọi BFF              | API object giữ HTTP verb, path và body. Dùng HTTP client chung, truyền signal khi đọc và parse payload          | [roles.api.ts](../client/features/roles/roles.api.ts) · [http.ts](../client/lib/http.ts) |
| Đọc và làm mới dữ liệu    | React Query giữ server state. Query key chứa ID, phạm vi người dùng và tham số làm thay đổi kết quả khi áp dụng | [roles.queries.ts](../client/features/roles/roles.queries.ts)                            |

Ví dụ, khi mở danh sách Vai trò, bảng truyền cách sắp xếp vào hook, hook đưa nó vào query key và API gửi nó lên BFF. Khi sửa vai trò, form kiểm tra dữ liệu bằng React Hook Form và Zod. Sau khi ghi thành công, mutation làm mới danh sách, chi tiết và dữ liệu tài khoản phụ thuộc. Khi lỗi, giữ form đang sửa và hiển thị thông báo theo locale. Chỉ gắn lỗi API vào một trường khi response có đường dẫn trường rõ ràng. Để React Query quản lý trạng thái tải và retry. Tránh hiển thị cùng lỗi ở nhiều tầng. Khi thử lại cùng thao tác có khóa chống trùng, giữ nguyên khóa. Đối chiếu verb, quyền và payload với controller của endpoint đang sửa. [Controller Vai trò](../server/apps/bff/src/app/modules/role/controllers/role.controller.ts)

## UI và điều hướng

- Khi thêm hoặc sửa màn hình quản trị, áp dụng [quy chuẩn bố cục dashboard](ui/dashboard/CONVENTIONS.md) cho danh sách, menu từng dòng, khung chi tiết và biểu mẫu.

- Khi lưu phân quyền, chỉ kiểm tra các mã được cấp, thu hồi và quyền phụ thuộc cần cấp. Giữ nguyên các mã cũ ngoài danh mục để chúng không chặn thao tác trên quyền khác.
- Bảng Phân quyền giữ bốn cột chung **Xem, Tạo, Sửa, Xóa** cho mỗi vai trò. Khi thêm nghiệp vụ, nhóm các mã quyền theo thao tác trong [cấu hình quyền của từng trang](../server/libs/constants/src/lib/dashboard-permissions.ts). Thao tác thay đổi dữ liệu hoặc trạng thái bản ghi thuộc **Sửa**, kể cả xác nhận, hủy đơn, đổi chuyến và điều chỉnh giá. Chỉ dùng **Xóa** khi xóa bản ghi. Không thêm cột chung cho thao tác riêng của một trang. Giữ kiểm thử bốn cột và bổ sung trường hợp cấp, thu hồi cả nhóm trong [kiểm thử phân quyền](../client/test/base.test.mjs).
- Khai báo mỗi trang một lần trong cấu hình chung. Menu và bảng phân quyền dùng cùng danh sách. Route con dùng đích của trang cha trong `PageAccess`. Thêm biểu tượng trong [sections.ts](../client/features/dashboard/sections.ts) và nhãn cho cả hai ngôn ngữ.
- Trong component dùng `usePagePermissions(page, permissions)`. Ngoài React dùng `getPagePermissions`. Kiểm tra `canView`, `canCreate`, `canEdit`, `canDelete` cho cả nhóm. Với nút riêng như thu tiền mặt, kiểm tra `can("payment.collect_cash")` để giữ đúng phạm vi của vai trò chỉ có một phần quyền.
- Trong `server/`, chạy `npm run generate:permissions` sau khi đổi cấu hình rồi chạy `npm run check:permissions`. Dùng script để cập nhật `permissions.generated.ts`.
- Bộ lọc danh sách nằm trong thanh công cụ chung. Dùng bộ lọc dạng danh sách cho các lựa chọn và [bộ lọc khoảng ngày](../client/components/shared/data-table/date-range-filter.tsx) cho từng khoảng. Với bảng phân trang phía server, sắp xếp theo cột trước khi phân trang và về trang đầu khi đổi thứ tự.

- Dùng primitive trong `components/ui/` và thành phần tổng hợp trong `components/shared/`. Bảng dùng toolbar, bộ lọc và phân trang chung. Code nghiệp vụ lấy dữ liệu từ feature. [Bảng dùng chung](../client/components/shared/data-table/)
- Khi cần tooltip, dùng [LabeledTooltip](../client/components/shared/labeled-tooltip.tsx) hoặc [TooltipButton](../client/components/shared/tooltip-button.tsx) cho nút có nhãn truy cập. Không dùng thuộc tính HTML `title` để tạo tooltip. Giữ `title` khi cần đặt tên truy cập cho `iframe`.
- Form dashboard dùng control và kích thước mặc định của bộ UI. Đánh dấu trường bắt buộc sát nhãn và đồng bộ với validation. Trường chọn có tìm kiếm dùng combobox hiện có. [FormCombobox](../client/features/dashboard/components/form-combobox.tsx)
- Trường chọn ngày trong dashboard dùng Calendar và Popover của bộ UI, gắn popup vào container của dashboard. Với dữ liệu chỉ có ngày, lưu theo định dạng `yyyy-MM-dd`. [FormDatePicker](../client/features/dashboard/components/form-date-picker.tsx) · [Calendar](../client/components/ui/calendar.tsx)
- Màu, font và bo góc tập trung ở `app/globals.css`. Chọn đúng vùng `.public-site` hoặc `.dashboard-scope` trước khi đổi style và gắn popup vào container của layout tương ứng. [Theme](../client/app/globals.css)
- Route giữ locale trong URL. Dùng navigation của dự án cho link và redirect nội bộ. Khi thêm nội dung, bổ sung cùng key cho `vi` và `en`. [Navigation](../client/i18n/navigation.ts) · [Bản dịch](../client/messages/)
