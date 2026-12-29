# Frontend

Route ở `client/app/[locale]/` chọn layout, kiểm tra quyền trang dashboard và gắn màn hình. Màn hình, form và dữ liệu nghiệp vụ nằm cùng nhau ở `client/features/<domain>/`. Alias `@/` trỏ về `client/`.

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

Ví dụ, khi mở danh sách Vai trò, screen truyền cách sắp xếp vào hook, hook đưa nó vào query key và API gửi nó lên BFF. Khi sửa vai trò, form kiểm tra dữ liệu bằng React Hook Form và Zod. Sau khi ghi thành công, mutation làm mới danh sách, chi tiết và dữ liệu tài khoản phụ thuộc. Khi lỗi, giữ form đang sửa và hiển thị thông báo theo locale. Chỉ gắn lỗi API vào một trường khi response có đường dẫn trường rõ ràng. Đối chiếu verb, quyền và payload với controller của endpoint đang sửa. [Controller Vai trò](../server/apps/bff/src/app/modules/role/controllers/role.controller.ts)

## UI và điều hướng

- Khi thêm hoặc sửa màn hình quản trị, áp dụng [quy chuẩn bố cục dashboard](ui/dashboard/CONVENTIONS.md) cho danh sách, menu từng dòng, khung chi tiết và biểu mẫu.

- Khi lưu phân quyền, chỉ kiểm tra các mã được cấp, thu hồi và quyền phụ thuộc cần cấp. Giữ nguyên các mã cũ ngoài danh mục để chúng không chặn thao tác trên quyền khác.
- Bảng Phân quyền giữ bốn cột chung **Xem, Tạo, Sửa, Xóa** cho mỗi vai trò. Khi thêm nghiệp vụ, nhóm các mã quyền theo thao tác trong [cấu hình quyền của từng trang](../server/libs/constants/src/lib/dashboard-permissions.ts). Thao tác thay đổi dữ liệu hoặc trạng thái bản ghi thuộc **Sửa**, kể cả xác nhận, hủy đơn, đổi chuyến và điều chỉnh giá. Chỉ dùng **Xóa** khi xóa bản ghi. Không thêm cột chung cho thao tác riêng của một trang. Giữ kiểm thử bốn cột và bổ sung trường hợp cấp, thu hồi cả nhóm trong [kiểm thử phân quyền](../client/test/base.test.mjs).
- Khai báo mỗi trang một lần trong cấu hình chung. Menu và bảng phân quyền dùng cùng danh sách. Route con dùng đích của trang cha trong `PageAccess`. Thêm biểu tượng trong [sections.ts](../client/features/dashboard/sections.ts) và nhãn cho cả hai ngôn ngữ.
- Trong component dùng `usePagePermissions(page, permissions)`. Ngoài React dùng `getPagePermissions`. Kiểm tra `canView`, `canCreate`, `canEdit`, `canDelete` cho cả nhóm. Với nút riêng như thu tiền mặt, kiểm tra `can("payment.collect_cash")` để giữ đúng phạm vi của vai trò chỉ có một phần quyền.
- Trong `server/`, chạy `npm run generate:permissions` sau khi đổi cấu hình rồi chạy `npm run check:permissions`. Dùng script để cập nhật `permissions.generated.ts`.
- Bộ lọc danh sách nằm trong thanh công cụ chung. Dùng bộ lọc dạng danh sách cho các lựa chọn và [bộ lọc khoảng ngày](../client/components/shared/data-table/date-range-filter.tsx) cho từng khoảng. Với bảng phân trang phía server, sắp xếp theo cột trước khi phân trang và về trang đầu khi đổi thứ tự.

- Dùng primitive trong `components/ui/` và thành phần tổng hợp trong `components/shared/`. Bảng dùng toolbar, bộ lọc và phân trang chung. Code nghiệp vụ lấy dữ liệu từ feature. Demo và mock nằm riêng ở `template/`. [Bảng dùng chung](../client/components/shared/data-table/)
- Khi cần tooltip, dùng [LabeledTooltip](../client/components/shared/labeled-tooltip.tsx) hoặc [TooltipButton](../client/components/shared/tooltip-button.tsx) cho nút có nhãn truy cập. Không dùng thuộc tính HTML `title` để tạo tooltip. Giữ `title` khi cần đặt tên truy cập cho `iframe`.
- Form dashboard dùng control và kích thước mặc định của bộ UI. Đánh dấu trường bắt buộc sát nhãn và đồng bộ với validation. Trường chọn có tìm kiếm dùng combobox hiện có. [FormCombobox](../client/features/dashboard/components/form-combobox.tsx)
- Trường chọn ngày trong dashboard dùng Calendar và Popover của bộ UI, gắn popup vào container của dashboard. Với dữ liệu chỉ có ngày, lưu theo định dạng `yyyy-MM-dd`. [FormDatePicker](../client/features/dashboard/components/form-date-picker.tsx) · [Calendar](../client/components/ui/calendar.tsx)
- Màu, font và bo góc tập trung ở `app/globals.css`. Chọn đúng vùng `.public-site` hoặc `.template-scope` trước khi đổi style và gắn popup vào container của layout tương ứng. [Theme](../client/app/globals.css)
- Route giữ locale trong URL. Dùng navigation của dự án cho link và redirect nội bộ. Khi thêm nội dung, bổ sung cùng key cho `vi` và `en`. [Navigation](../client/i18n/navigation.ts) · [Bản dịch](../client/messages/)
