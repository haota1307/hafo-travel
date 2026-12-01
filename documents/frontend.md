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

- Dùng primitive trong `components/ui/` và thành phần tổng hợp trong `components/shared/`. Bảng dùng toolbar, bộ lọc và phân trang chung. Code nghiệp vụ lấy dữ liệu từ feature. Demo và mock nằm riêng ở `template/`. [Bảng dùng chung](../client/components/shared/data-table/)
- Form dashboard dùng control và kích thước mặc định của bộ UI. Đánh dấu trường bắt buộc sát nhãn và đồng bộ với validation. Trường chọn có tìm kiếm dùng combobox hiện có. [FormCombobox](../client/features/dashboard/components/form-combobox.tsx)
- Trường chọn ngày trong dashboard dùng Calendar và Popover của bộ UI, gắn popup vào container của dashboard. Với dữ liệu chỉ có ngày, lưu theo định dạng `yyyy-MM-dd`. [FormDatePicker](../client/features/dashboard/components/form-date-picker.tsx) · [Calendar](../client/components/ui/calendar.tsx)
- Màu, font và bo góc tập trung ở `app/globals.css`. Chọn đúng vùng `.public-site` hoặc `.template-scope` trước khi đổi style và gắn popup vào container của layout tương ứng. [Theme](../client/app/globals.css)
- Route giữ locale trong URL. Dùng navigation của dự án cho link và redirect nội bộ. Khi thêm nội dung, bổ sung cùng key cho `vi` và `en`. [Navigation](../client/i18n/navigation.ts) · [Bản dịch](../client/messages/)
