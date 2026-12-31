# 16: BFF và thư viện dùng chung

**Spec:** [Refactor backend](../../../specs/backend-refactor.md)

**What to build:** Các ứng dụng tiếp tục nhận đúng danh tính, quyền, dữ liệu và lỗi qua BFF. RPC, lệnh, sự kiện và Saga vẫn được xử lý nhất quán khi thử lại hoặc phục hồi sau gián đoạn.

**Blocked by:** None (can start immediately)

**Status:** resolved

Theo [quyết định kiểm thử](../../../specs/backend-refactor.md#quyết-định-kiểm-thử), ưu tiên HTTP qua BFF và đọc lại dữ liệu đã lưu. Chỉ kiểm thử riêng phần HTTP chưa bao quát.

## Tiêu chí nghiệm thu

- [x] Rà các thành phần dùng chung của BFF và toàn bộ thư viện, ghi nhận app sử dụng. Bao gồm cấu hình, hằng số, kiểu giao tiếp, schema, entity, tiện ích và thư viện chuyển nhật ký, thông báo. Chỉ hợp nhất quy tắc có cùng ý nghĩa.
- [x] Đối chiếu yêu cầu thành công, dữ liệu sai, chưa đăng nhập và thiếu quyền qua BFF. Kiểm tra middleware, guard, decorator và interceptor vẫn bảo toàn mã xử lý, lỗi và phản hồi được bọc đúng một lần.
- [x] Đối chiếu lời gọi gRPC qua nhiều chặng về mã xử lý, thời hạn còn lại và lỗi khi hết thời gian. Giữ API công khai và khả năng sử dụng của các app hiện có khi dọn helper hoặc regex.
- [x] Kiểm tra tên topic, phiên bản và loại lệnh hoặc sự kiện hợp lệ và không hợp lệ. Dùng các test Kafka và Saga hiện có để đối chiếu giao lại, thử lại, phục hồi và bù trừ khi HTTP chưa thể quan sát đầy đủ.
- [x] Với thay đổi dùng chung, kiểm tra app tiêu thụ và các đăng ký gián tiếp trước khi bỏ export. Không thay đổi kiểu dữ liệu lưu, contract hoặc quy tắc riêng của từng app.

## Kết quả kiểm tra

83/83 ca Kafka và 211/211 ca Saga đạt. Nhóm chạy lại gồm interceptor, gRPC qua hai chặng, phiên và quyền, tạo đơn, điểm tập trung, tư vấn, trợ lý và Saga qua BFF có 148 ca đạt, một ca trình duyệt chưa bật. Đối chiếu 5.040 mẫu topic và 1.728 mẫu UUID cho kết quả khớp. Giữ quy tắc riêng của mã JWT, biên nhận Audit và xác nhận giao thông báo. Bảng nơi dùng của 14 thư viện được ghi tại ticket 17.
