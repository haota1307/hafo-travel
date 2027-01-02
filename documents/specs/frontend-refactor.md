# Refactor frontend và gỡ giao diện demo

Status: ready-for-agent

## Mục tiêu và phạm vi

### Vấn đề

Khi sửa danh sách Đơn đặt tour, người phát triển phải đọc cả xử lý URL, bộ lọc, cấu hình cột, trạng thái và xuất dữ liệu trong cùng màn hình. Ba danh mục Điểm đến, Điểm tập trung và Chính sách độ tuổi lặp lại cách mở khung chi tiết và xác nhận xóa. Một thay đổi nhỏ dễ bị bỏ sót ở màn hình khác.

Website và dashboard đã có đủ mẫu giao diện thực tế. Bản demo vẫn chứa bản dịch mà các bảng đang dùng, còn dashboard dùng chung phạm vi CSS với demo. Xóa trực tiếp có thể làm mất nhãn, màu sắc hoặc chức năng đang hoạt động.

### Giải pháp

Rà soát toàn bộ frontend do dự án quản lý, gồm route, dashboard, website công khai, xác thực, tài khoản, giỏ hàng, đặt tour, trợ lý, component, hook, API, tiện ích, bản dịch, CSS, cấu hình và kiểm thử. Lấy màn hình đang sử dụng làm mẫu phát triển. Tách phần ứng dụng cần giữ trước khi gỡ demo. Người dùng tiếp tục thực hiện các thao tác hiện có với cùng giao diện và kết quả.

## Hành vi mong muốn

### Câu chuyện người dùng

1. Là khách truy cập, tôi muốn mở liên kết cũ và chuyển ngôn ngữ đúng trang để tiếp tục xem nội dung đã chọn.
2. Là khách truy cập, tôi muốn tìm và xem tour trên điện thoại lẫn máy tính để chọn chuyến phù hợp.
3. Là khách hàng, tôi muốn đăng nhập và trở lại đúng nơi đang thao tác để tiếp tục công việc.
4. Là khách hàng, tôi muốn các chuyến trong giỏ và thông tin đã chọn được giữ đúng như hiện tại để kiểm tra trước khi đặt.
5. Là khách hàng, tôi muốn tạo và xem lại Đơn đặt tour với đúng giá và trạng thái để biết bước tiếp theo.
6. Là nhân viên, tôi muốn chỉ thấy trang và thao tác được cấp quyền để làm việc đúng phạm vi.
7. Là nhân viên, tôi muốn tìm kiếm, lọc, sắp xếp và chuyển trang đúng thứ tự để tìm bản ghi cần xử lý.
8. Là nhân viên, tôi muốn chọn dòng, thao tác hàng loạt và xuất đúng dữ liệu đã chọn để tránh xử lý nhầm.
9. Là nhân viên, tôi muốn mở chi tiết, sửa, hủy hoặc đóng khung theo cùng quy ước để biết mình đang thao tác trên bản ghi nào.
10. Là nhân viên, tôi muốn nhận cảnh báo khi có nguy cơ mất bản nháp để có thể quay lại nhập tiếp.
11. Là nhân viên, tôi muốn giữ nội dung đã nhập khi lưu lỗi và thấy thông báo đúng ngôn ngữ để sửa hoặc thử lại.
12. Là nhân viên, tôi muốn thấy danh sách và chi tiết cập nhật sau khi lưu để không cần tải lại trang.
13. Là nhân viên, tôi muốn xác nhận trước khi xóa và biết khi bản ghi còn được sử dụng để tránh làm hỏng dữ liệu liên quan.
14. Là nhân viên, tôi muốn sửa từng loại danh mục theo đúng quy tắc áp dụng cho hành trình và chuyến để giữ thông tin đã báo cho khách.
15. Là người dùng dashboard, tôi muốn bảng, hộp thoại, lịch và thông báo giữ đúng giao diện sáng hoặc tối để đọc rõ nội dung.
16. Là người phát triển, tôi muốn đọc màn hình chính và nhận ra ngay nguồn dữ liệu, quyền và hành động để tìm đúng chỗ sửa.
17. Là người phát triển, tôi muốn sửa hành vi dùng chung ở một nơi để các màn hình liên quan nhất quán.
18. Là người phát triển, tôi muốn giữ quy tắc riêng của từng nghiệp vụ ngay trong feature để thay đổi một luồng không ảnh hưởng luồng khác.
19. Là người phát triển, tôi muốn dùng ví dụ từ sản phẩm và được lint báo lỗi import để phát triển màn hình mới theo quy ước hiện tại.
20. Là người bảo trì, tôi muốn bỏ demo cùng tài nguyên chỉ phục vụ demo để giảm khối lượng code cần duy trì.

### Quyết định triển khai

- Giữ Next.js App Router và tổ chức theo feature. Cho phép di chuyển, đổi tên và gộp hoặc tách module theo trách nhiệm. Route chọn layout, kiểm tra quyền trang và gắn màn hình. Màn hình điều phối dữ liệu và tương tác chính.
- Dùng module Vai trò làm mẫu. Bảng quản lý hiển thị và tương tác, cấu hình cột mô tả từng cột, menu chứa thao tác, khung chi tiết điều phối chế độ xem và sửa, form xử lý nhập liệu và validation. Gộp phần ngắn có liên hệ chặt chẽ. Chỉ tạo thư mục khi cần.
- Dùng hook cho logic React có trạng thái hoặc vòng đời, hàm thuần cho biến đổi dữ liệu. Gom trạng thái mở tạo, xem, sửa, xác nhận xóa và đóng khung của ba danh mục vào hook chung trong feature. Quyền, nội dung xác nhận, xử lý lỗi và cập nhật nghiệp vụ vẫn thuộc từng danh mục.
- Ưu tiên dùng chung trong feature. Đưa phần có cùng hành vi ở nhiều feature vào tầng dùng chung thích hợp. Phân biệt UI cơ bản, component tổng hợp, UI dashboard và UI website. Tránh import sâu vào nội bộ feature khác. Nếu chỉ giống hình thức, chia sẻ phần hiển thị. Chấp nhận vài dòng lặp dễ hiểu khi tổng quát hóa cần quá nhiều tùy chọn.
- Đặt tên theo chức năng, giảm JSX lồng sâu, điều kiện ba ngôi nối tiếp và logic phức tạp trong JSX. Bỏ state suy ra được, effect, memo hóa, import và code không còn cần thiết. Có thể dùng reducer cho các chuyển trạng thái liên quan hoặc tổ chức lại component để giảm truyền props qua nhiều tầng.
- Giữ React Hook Form và Zod. Suy type từ schema khi cùng contract, tái sử dụng type và hằng số có ý nghĩa. Hạn chế any, ép kiểu và khẳng định giá trị khác null. Đặt giá trị đơn giản gần nơi dùng, tránh tập trung mọi hằng số vào một module.
- Dùng React Query cho dữ liệu máy chủ. Màn hình gọi hook, hook gọi API của feature qua HTTP client chung. Query key phản ánh đối tượng, phạm vi người dùng và tham số làm thay đổi kết quả. Truyền tín hiệu hủy khi đọc, làm mới đúng dữ liệu phụ thuộc sau mutation. Tránh lặp xử lý loading, lỗi và retry ở nhiều tầng.
- Tận dụng design token và biến thể component. Gom nhóm class lặp cùng mục đích, bỏ CSS không còn dùng, giữ các class đơn giản tại chỗ. Giữ bố cục responsive, vùng hiển thị popup, font và màu ở cả hai theme.
- Gỡ demo tại /vi/template và /en/template cùng các trang con. Chuyển chuỗi còn dùng sang nhóm dịch phù hợp ở cả hai ngôn ngữ và đổi phạm vi CSS của dashboard. Kiểm tra cả selector trong test, portal, trình biên tập và xem trước. Loại bỏ riêng tài nguyên, cấu hình, test và dependency chỉ dành cho demo. Giữ kiểm thử bảng dùng chung dù tên cũ có chữ template. Đồng bộ lockfile và script kiểm thử.
- Cập nhật quy ước frontend với ví dụ thật về cấu trúc, đặt tên, tách logic, tái sử dụng UI và gọi API. Tận dụng ESLint và formatter hiện có để phát hiện import thừa và ngăn phụ thuộc sai tầng. Không giới hạn số dòng file hay hàm.
- Chỉ sửa lỗi kỹ thuật khi xác định được nguyên nhân và kết quả đúng. Ghi riêng vấn đề cần quyết định nghiệp vụ để người dùng xem xét.

## Quyền và contract liên quan

Giữ route ngoài demo, phân quyền trang và từng thao tác, phiên đăng nhập, HTTP method, endpoint BFF, payload, phản hồi và cách hiển thị lỗi. Chỉ gắn lỗi vào trường khi phản hồi xác định rõ trường đó.

Giữ chuyển hướng và liên kết theo ngôn ngữ của Trang nội dung theo ADR 0001. Giữ khóa chống trùng cho cùng thao tác thử lại và giới hạn retry theo ADR 0004. Theo ADR 0014, hành trình tham chiếu Điểm đến, còn Điểm tập trung của chuyến và Chính sách độ tuổi đã áp dụng chỉ đổi khi nhân viên chủ động cập nhật tại nơi sử dụng.

## Quyết định kiểm thử

Ưu tiên kiểm tra qua luồng trên màn hình hiện có với dữ liệu, quyền và thao tác tương đương trước và sau refactor. Đối chiếu kết quả người dùng thấy và yêu cầu gửi tới BFF. Không ràng buộc test với tên hook, số component, cách lưu state hoặc vị trí file.

- Dùng lại các bài kiểm thử truy cập dashboard, quyền và danh sách Đơn đặt tour, bảng dùng chung và quản lý ba danh mục. Bao gồm trường hợp thiếu quyền, không có kết quả, lỗi tải, lỗi lưu, hủy thao tác và xóa bị từ chối.
- Dùng lại kiểm thử xác thực, bản dịch website, giỏ hàng, tạo và xem Đơn đặt tour, thanh toán và bản nháp hành trình theo phạm vi ảnh hưởng. Kiểm tra đăng nhập, điều hướng và dữ liệu sau thao tác.
- Kiểm tra trực tiếp contract HTTP khi cần phân biệt tham số phân trang, phạm vi cache hoặc khóa chống trùng mà màn hình không thể hiện đủ. Chỉ bổ sung test cho khoảng trống có rủi ro.
- Đối chiếu giao diện trước và sau ở hai locale, kích thước màn hình và theme liên quan. Ghi rõ luồng nào đã chạy thực tế, luồng nào chỉ kiểm tra bằng test tự động hoặc chưa xác minh.

## Tiêu chí nghiệm thu

- [ ] Cả hai locale và route con không còn phục vụ demo. Build, script, tài liệu và ứng dụng không phụ thuộc vào demo đã gỡ.
- [ ] Bảng, bộ lọc, phân trang, popup, thông báo và trình biên tập hiển thị đủ nhãn, đúng theme và bố cục sau khi tách CSS và bản dịch.
- [ ] Với cùng quyền và dữ liệu, danh sách trả về đúng bản ghi sau khi lọc, sắp xếp và chuyển trang. Thao tác hàng loạt và xuất dữ liệu giữ đúng phạm vi lựa chọn.
- [ ] Ba danh mục dùng chung logic mở và đóng khung. Hủy sửa, hủy xóa, lưu lỗi và xóa bị từ chối giữ đúng bản ghi, bản nháp và thông báo theo từng tình huống.
- [ ] Lưu thành công cập nhật các màn hình liên quan. Thử lại thao tác đã có khóa chống trùng không tạo thêm bản ghi.
- [ ] Các luồng công khai, đăng nhập, giỏ hàng và Đơn đặt tour giữ URL, dữ liệu, quyền và kết quả hiện tại.
- [ ] Quy ước frontend có ví dụ từ sản phẩm. ESLint phát hiện import thừa và vi phạm ranh giới đã quy định.
- [ ] Kiểm tra diff, định dạng, lint, TypeScript, các test liên quan và production build. Ghi kết quả và giới hạn xác minh, dừng tiến trình đã bật để kiểm tra.

## Ngoài phạm vi

Thiết kế lại UI, thêm chức năng, thay đổi nghiệp vụ, backend, auth, mô hình dữ liệu hoặc quyền. Không sửa trực tiếp mã sinh tự động hay mã thư viện, nâng phiên bản framework và thư viện đang dùng, thêm hệ thống quản lý state hoặc áp dụng một bộ khung CRUD bắt buộc cho mọi màn hình.

## Ghi chú

Khi được yêu cầu triển khai, agent chính phụ trách kiến trúc chung, component dùng chung, tích hợp, review, tài liệu và nghiệm thu. Ba subagent cùng model lần lượt phụ trách quản trị, website và luồng khách hàng, gỡ demo cùng dependency, CSS và bản dịch. Phân rõ quyền sửa file trước khi giao việc.

Bàn giao trên nhánh feat/frontend-refactor để người dùng review, giữ thay đổi chưa stage. Không tự commit, push, merge hoặc dùng Computer Use. Trạng thái sẵn sàng giao việc chỉ phản ánh mức độ đầy đủ của spec.

## Câu hỏi nghiệp vụ còn mở

Không có.
