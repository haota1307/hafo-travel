# 17: Loại bỏ cơ chế cũ và nghiệm thu xuyên suốt

**Spec:** [Điều phối đặt tour, thanh toán, hủy chuyến, đổi chuyến và hoàn tiền bằng Saga](../../../specs/booking-sagas.md)

**What to build:** Khách và nhân viên dùng cả năm quy trình trên dữ liệu thử nghiệm hiện có, kể cả khi hệ thống gián đoạn. Mỗi thao tác có một cơ chế điều phối và không phát lại lịch sử tài chính.

**Blocked by:** 02, 15, 16

**Status:** resolved

Đối chiếu [câu chuyện người dùng](../../../specs/booking-sagas.md#câu-chuyện-người-dùng) số 1–40 và [tiêu chí nghiệm thu](../../../specs/booking-sagas.md#tiêu-chí-nghiệm-thu) số 1–40 theo thứ tự trong spec.

## Tiêu chí nghiệm thu

- [x] Rà soát phần trùng còn lại sau từng ticket. Xác minh frontend không tự phát lệnh tạo thanh toán sau đặt tour. Đọc đơn, chạy worker và phát lại sự kiện cùng lúc không tạo hai đường xử lý một thao tác.
- [x] Kiểm tra các thao tác mới trên đơn thử nghiệm cũ và công việc còn dang dở. Không tạo hàng loạt Saga cho lịch sử, xóa dữ liệu hoặc phát lại lệnh thu hay hoàn. Hết hạn yêu cầu khách và QR vẫn hoạt động. Không có cờ bật tắt riêng từng luồng.
- [x] Xác minh cấu hình qua .env cho lịch thử tăng dần tối đa 60 giây, giới hạn 10 lần đồng bộ và 5 lần bù, gRPC 10 giây, quyền xử lý 30 giây, quét mỗi giây, lấy 50 việc, chạy 10 Saga trong đó tối đa 5 con cùng chuyến trên mỗi instance và lưu 90 ngày. Thử tạo QR vẫn theo hạn giữ chỗ.
- [x] Qua HTTP của BFF, đối chiếu đơn, chỗ, khoản thu, đối soát, phiếu hoàn và trạng thái sau phục hồi của cả năm luồng. Kiểm tra cả đơn đổi chuyến sau hủy và lần hủy tiếp theo. Dùng SePay giả lập, không chuyển tiền hoặc gửi thư thật.
- [x] Kiểm tra trình duyệt với phiên khách, người chỉ xem và người được can thiệp. Đối chiếu cảnh báo, phân quyền, thông báo SSE và lịch sử kiểm toán. Trên cả hai kho của thư viện, xác nhận kết quả tương đương về truy vấn, cha con, phục hồi và thử lại an toàn.
- [x] Đối chiếu lần lượt đủ 40 tiêu chí trong spec với bằng chứng kiểm thử tích hợp hoặc kết quả kiểm tra tương ứng. Ghi rõ tiêu chí chưa đạt hoặc chưa kiểm chứng trước khi kết luận nghiệm thu.

## Đối chiếu tiêu chí của spec

Các số dưới đây theo thứ tự trong mục nghiệm thu của spec. Tên file rút gọn theo thư mục [BFF](../../../../server/apps/bff/tests/), [Payment](../../../../server/apps/payment/tests/), [thư viện Saga](../../../../server/libs/saga-orchestration/tests/) và [trình duyệt](../../../../client/test/).

| Tiêu chí | Bằng chứng                                                                                                                                                                                                                                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1–4      | `customer-booking-create-http.spec.ts`, `customer-booking-payment-http.spec.ts` và `customer-checkout-browser.test.mjs` kiểm tra đóng trang, mất phản hồi, Payment ngừng 10 phút, gửi lại cùng khóa, đơn miễn phí và hạn riêng của nhân viên.                                                          |
| 5–8      | `customer-booking-payment-http.spec.ts` và `booking-confirm-http.spec.ts` kiểm tra cấp lại QR, đổi cọc sang trả đủ, xác nhận thủ công và đọc đơn đồng thời với worker khi hết hạn.                                                                                                                     |
| 9–12     | `customer-booking-payment-http.spec.ts` đối chiếu webhook với tra cứu, hai QR của cùng khoản, thời điểm ngân hàng ghi nhận và kết quả đến sau khi trả chỗ.                                                                                                                                             |
| 13–17    | `departure-readiness-http.spec.ts` và `booking-payment-http.spec.ts` kiểm tra danh sách thay đổi, cạnh tranh khi hủy, chuyển khoản đang xử lý, 100 đơn có một lỗi và hủy tiếp chuyến thay thế.                                                                                                         |
| 18–20    | `booking-change-departure-http.spec.ts` và `booking-payment-http.spec.ts` kiểm tra cạnh tranh chỗ cuối, giá mới 7, 5 và 4 triệu khi đã giữ 5 triệu và khôi phục đồng bộ sau khi chuyển chỗ.                                                                                                            |
| 21–23    | `booking-payment-http.spec.ts` và `refund-attachments-http.spec.ts` kiểm tra mất phản hồi sau ghi, hạn mức cạnh tranh, hai phiếu cùng số tiền và bổ sung chứng từ riêng tư sau lỗi Media.                                                                                                              |
| 24       | `departure-notifications-http.spec.ts` và `saga-notifications-http.spec.ts` kiểm tra lưu yêu cầu gửi khi Notification ngừng và phát lại không trùng.                                                                                                                                                   |
| 25–27    | `transactional-start.spec.ts`, `worker-recovery.spec.ts`, `signal-delivery.spec.ts` và `customer-booking-payment-http.spec.ts` kiểm tra rollback, dừng sau commit, hết quyền xử lý, sửa đơn trong lúc đợi Payment và tín hiệu trùng, sớm, muộn.                                                        |
| 28–29    | `safe-retry.spec.ts`, `compensation-retry.spec.ts` và `reconciliation.spec.ts` kiểm tra giới hạn thử lại, xác minh khi mất phản hồi và bù ngược. HTTP kiểm tra cả cấu hình đóng khoản thu 2 lần với khoảng chờ tối đa 500 ms.                                                                          |
| 30–32    | `group.spec.ts`, `list.spec.ts`, `history.spec.ts` và `sagas-http.spec.ts` kiểm tra giới hạn 50/10/5, tra cứu cha con, lịch sử trên hai kho và dọn đúng mốc 90 ngày.                                                                                                                                   |
| 33       | `booking-payment-http.spec.ts` mô phỏng đơn cũ trong schema kiểm thử, giữ khoản thu và phiếu hoàn nhưng không có lịch sử Saga. Sau khởi động lại, chỉ phiếu hoàn mới tạo một Saga. `departure-readiness-http.spec.ts` và `customer-booking-payment-http.spec.ts` kiểm tra hạn yêu cầu của khách và QR. |
| 34–36    | `sagas-browser.test.mjs`, `operation-progress-browser.test.mjs` và `sagas-http.spec.ts` kiểm tra thống kê, tìm kiếm, lọc, liên kết chi tiết và cảnh báo theo quyền trên bốn trang nghiệp vụ.                                                                                                           |
| 37–39    | `sagas-http.spec.ts` và `sagas-browser.test.mjs` kiểm tra quyền riêng cho xem, thử lại và xác minh, phiên bản cũ, hai người can thiệp cùng lúc và nhật ký kiểm toán.                                                                                                                                   |
| 40       | `saga-notifications-http.spec.ts` và `saga-notifications-browser.test.mjs` kiểm tra người nhận theo quyền hiện hành, SSE, mở đúng chi tiết và thu hồi quyền.                                                                                                                                           |

## Kết quả kiểm tra tích hợp

- Thư viện Saga đạt 211/211 ca trên PostgreSQL và MongoDB.
- Các bộ HTTP đạt 40 ca nghiệp vụ Booking, 139 ca tích hợp Payment và 10 ca quản lý Saga, thông báo, bao gồm hai ca Chrome với BFF kiểm thử.
- Ba ca Chrome về hoàn tiền chạy riêng với BFF kiểm thử đều đạt sau khi chạy lại. Các ca này kiểm tra lập và hủy phiếu, lịch sử của khách và quyền truy cập chứng từ. Ca chứng từ từng hết thời gian chờ khi mở lại phiếu sau lần bổ sung thứ hai.
- Hai ca Chrome dùng BFF mô phỏng kiểm tra khách đóng rồi mở trang đặt tour và trạng thái tại bốn trang nghiệp vụ.

Các phiên phân quyền, SePay và gửi thư được mô phỏng. Dữ liệu kiểm thử được cô lập. Hai migration Booking và Payment đã chạy trên kho kiểm thử. Không thay đổi dữ liệu của môi trường phát triển.
