# Cụm trang public Hafo Travel

Hafo Travel dùng Next.js App Router hiện có, với nội dung gợi ý hành trình Việt Nam bằng tiếng Việt và tiếng Anh. Khung tám section và các tương tác được tái sử dụng từ bản clone; nguồn khảo sát nằm trong [TEARDOWN](TEARDOWN.md).

## Chạy và cấu hình

Chạy `npm run dev` trong `client`, mở `/vi` hoặc `/en`. Locale mặc định là `vi`; nút VI/EN giữ pathname, query và hash.

Quản trị viên chỉnh tên, khẩu hiệu, thông tin liên hệ, logo, favicon và SEO tại `/[locale]/dashboard/site-settings`. Website lấy cấu hình qua BFF và dùng các giá trị trong `site.config.ts` cùng bản dịch khi chưa có bản lưu hoặc khi dịch vụ tạm gián đoạn. Hotline, email, địa chỉ và liên kết có thể để trống. Các trang có tiêu đề và mô tả riêng giữ nội dung SEO của từng trang, cùng hậu tố tiêu đề và ảnh chia sẻ từ cấu hình chung.

Đặt `NEXT_PUBLIC_SITE_URL` thành origin HTTPS chính thức khi triển khai. Khi chưa có, metadata dùng `http://localhost:3000` cho phát triển và chưa xuất canonical/hreflang tuyệt đối. Không suy ra domain từ tên thương hiệu hoặc email.

| Trang                | Đường dẫn sau `/vi` hoặc `/en` |
| -------------------- | ------------------------------ |
| Trang chủ            | `/`                            |
| Trải nghiệm Việt Nam | `/experiences`                 |
| Liên hệ              | `/contacts`                    |
| Hà Giang             | `/kham-pha-ha-giang`           |
| Đà Lạt               | `/nghi-duong-da-lat`           |
| Hội An               | `/trai-nghiem-hoi-an`          |
| Ninh Bình            | `/kham-pha-ninh-binh`          |
| Hạ Long              | `/hanh-trinh-ha-long`          |
| Phú Quốc             | `/nghi-duong-phu-quoc`         |
| Điều khoản           | `/terms-and-conditions`        |
| Bảo mật              | `/privacy-policy`              |

Sáu URL retreat cũ redirect 308 sang URL tương ứng; `/coaches` và `/trai-nghiem` redirect 308 trực tiếp tới `/experiences`, giữ locale và query. Route trải nghiệm đặt tiếng Anh cho cả hai locale, nội dung dịch theo locale; slug sáu hành trình giữ nguyên. Bảng tương thích duy nhất ở `data/legacy-routes.ts`, được `next.config.ts` sử dụng.

## Sửa ở đâu

```text
app/[locale]/(public)/       Route mỏng, layout, metadata và social image
features/public-site/
  components/               Header, footer, card, form, gallery, menu và popup
  sections/                 Tám section trang chủ
  pages/                    Trang public; RetreatPage và LegalPage dùng chung
  data/
    experiences.ts          12 trải nghiệm, ghép bản dịch của request hiện tại
    retreats.ts             Card lấy cùng nguồn dữ liệu với trang chi tiết
    retreat-details.ts      Type và danh mục sáu hành trình
    retreats/               Dữ liệu ảnh và cấu hình từng hành trình
    image-assets.ts         ID ảnh, vai trò section và kích thước
    photo-assets.json       Nguồn, tác giả, license, alt, kích thước, điểm crop
    legacy-routes.ts        URL tương thích cũ
  styles/                   Layout và tương tác scope public
  metadata.ts               Metadata theo locale và origin cấu hình
  site.config.ts            Nhận diện, liên hệ và đơn vị tiền
messages/vi.json, en.json    Nội dung public trong namespace publicSite
public/public-site/                Logo, icon, ảnh WebP và font có license
```

## Dữ liệu và hành vi

- Giữ nguyên thứ tự tám section, sáu card hành trình, ba nhóm trải nghiệm, grid bốn ảnh của gallery và các control Base UI hiện có.
- Các giá trị trang trải nghiệm và các bước trang chủ dùng cấu hình riêng, render chung `HowWorksItem`; giữ rich text, class compact và data-animation theo từng vị trí.
- Reveal qua IntersectionObserver/Web Animations API dùng `publicMotion` trong `components/public-reveal.ts`. Điều hướng mục trong trang nằm trong `components/public-section-navigation.ts`. Các tương tác public gồm menu Sheet, Popover trải nghiệm, Carousel mobile, scroll snap và sticky navigation. Reveal và cuộn theo mục tôn trọng tùy chọn reduced motion.
- Mục chuyên gia demo được thay bằng 12 góc nhìn du lịch Việt Nam. Card và Popover giới thiệu địa điểm, không tạo hồ sơ nhân viên hoặc chứng chỉ.
- Card và detail cùng lấy giá/slug/ảnh từ `retreatDetails`. Giá có kiểu `number | null`; hiện là `null` và hiển thị “Liên hệ tư vấn”. Khi có giá thật, hiển thị VND theo locale, không quy đổi từ giá demo.
- Lịch trình là gợi ý; chưa công bố ngày khởi hành, số chỗ, đánh giá khách hàng hay quan hệ đối tác. Các khối dấu ấn địa phương thay cho nhân sự demo.
- Ảnh trong phần hương vị là cảm hứng ẩm thực Việt Nam, có địa điểm chụp dưới từng ảnh; không được hiểu là thực đơn đã bao gồm. Không gắn ảnh của địa phương khác với chú thích sai địa điểm.
- Form giữ React Hook Form + Zod và Alert báo chưa có dịch vụ gửi. Submit hợp lệ không báo thành công và không có request POST. Điện thoại/email là kênh liên hệ trực tiếp.
- Lựa chọn cookie dùng key `public-site.cookie-choice`; tự chuyển lựa chọn từ khóa cũ khi có và chỉ xóa khóa cũ sau khi lưu thành công. Không cài analytics hoặc marketing cookie.

## Style và ảnh

Theme public đặt trong `.public-site` với `.site-inverse` cho các vùng nền tối. [app/globals.css](../../app/globals.css)

CSS của bố cục và tương tác nằm trong `features/public-site/styles/` và áp dụng trong `.public-site`. Font `Public Inter` và license Inter được lưu local. Đơn vị fluid `--site-unit` áp dụng trong layout public, giữ font-size mặc định trên `html`.

Ảnh nội dung qua `PublicImage`/Next Image có width, height và sizes; ảnh raster dùng tối ưu của Next. Hero dùng hai lớp từ cùng một ảnh thật để giữ cấu trúc nhiều lớp mà không tạo địa điểm giả. Các ảnh nội dung khác được chọn riêng theo vai trò. Nguồn và mapping đầy đủ trong [ASSETS](ASSETS.md); màu, logo và font trong [BRAND](BRAND.md).

Portal Sheet/Popover tiếp tục lấy node hiện tại qua `usePublicPortalContainer`. Không import provider, mock hoặc CSS từ `template/` vào public.

## Kiểm tra

Chạy formatter/lint trong phạm vi sửa, `npm run test:base` và `npm run build`. Test public kiểm tra cấu trúc vi/en, ICU/rich text, dữ liệu sáu hành trình/12 trải nghiệm, giá card/detail và asset local. Kết quả browser, route, responsive và giới hạn kiểm tra được ghi riêng trong [QA](QA.md). Build hoặc HTTP 200 không thay thế bằng chứng giao diện/tương tác.
