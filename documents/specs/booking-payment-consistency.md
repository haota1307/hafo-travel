# Nhất quán khoản thu và phiếu hoàn

## Mục tiêu và phạm vi

Giữ đúng giá trị khoản thu và hạn mức hoàn khi Booking và Payment xử lý đồng thời. Áp dụng cùng [quy tắc hoàn tiền](manual-booking-refunds.md) và [điều chỉnh khoản thu](kafka-workflows.md).

## Hành vi mong muốn

- Chỉ tính khoản chuyển khoản đã được Booking ghi nhận và vẫn hợp lệ tại Payment khi lập phiếu hoàn.
- Nếu thu hồi giao dịch làm âm số dư lịch sử, giữ nguyên giao dịch và để cơ chế thử lại, can thiệp của Saga xử lý. Nhân viên cần đối chiếu phiếu hoàn trước khi thử lại.
- Khi giá hoặc hạn giữ chỗ thay đổi, từ chối yêu cầu tạo QR cũ đến muộn. Nếu QR được tạo trước, áp dụng điều chỉnh như hiện tại.
- Không dùng giá trị đơn cũ để lập phiếu sau khi đơn đã đổi giá. Giữ khả năng thử lại cùng thao tác.
- Từ chối hủy thu tiền mặt nếu làm số dư âm tại bất kỳ thời điểm hoàn nào, kể cả khi đã có khoản thu bù sau đó.

## Quyền và contract liên quan

Giữ quyền và HTTP hiện có. Qua [gRPC Payment](../../server/libs/interfaces/src/lib/proto/payment/v1/payment.proto), Booking gửi mã khoản thu đã ghi nhận trong `CreateRefundRequest.accepted_payment_ids` và thứ tự điều chỉnh trong `adjustment_sequence` khi tạo khoản thu hoặc lập phiếu hoàn. Cập nhật Booking trước Payment khi triển khai lần lượt để tránh từ chối yêu cầu do thiếu dữ liệu từ Booking cũ.

## Tiêu chí nghiệm thu

- [x] Giao dịch chưa được Booking chấp nhận không làm tăng hạn mức hoàn. Không thu hồi giao dịch nếu số thu còn lại không đủ bù khoản đã hoàn.
- [x] Yêu cầu QR cũ không tạo khoản thu sau khi Payment áp dụng giá mới.
- [x] Payment từ chối hạn mức cũ sau khi tăng giá. Hai phiếu hợp lệ cùng đơn có thể được lập khi phản hồi đầu tiên đang trên đường về.
- [x] Thu bù sau thời điểm hoàn không cho phép hủy phiếu thu làm âm số dư lịch sử.
