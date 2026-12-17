# Ghi nhật ký qua Kafka khi nhân viên xác nhận ảnh

Ví dụ này bắt đầu ở bước 3 của [luồng upload ảnh](media-upload.md). Khi ảnh chuyển từ **Chờ xác nhận** sang **Sẵn sàng**, Media tạo sự kiện `image.confirm`. Trên `/dashboard/audit-logs`, nhân viên có quyền xem nhật ký sẽ thấy một mục **Xác nhận ảnh**.

Nếu chỉ có vài phút, hãy mở ba điểm chính theo thứ tự [tạo sự kiện](../../server/apps/media/src/app/modules/media/repositories/media.repository.ts#L60) → [gửi qua Kafka](../../server/libs/audit-delivery/src/lib/delivery.ts#L57) → [nhận và lưu ở Audit](../../server/apps/audit/src/app/modules/audit/consumers/audit-submission.consumer.ts#L29).

## Luồng ghi

```mermaid
sequenceDiagram
    actor User as Nhân viên
    participant BFF
    participant M as Media
    participant DB as MongoDB của Media
    participant K as Kafka
    participant A as Audit
    participant Log as MongoDB của Audit

    User->>BFF: Xác nhận ảnh
    BFF->>M: confirmUpload qua gRPC
    M->>M: Kiểm tra chủ phiên và đối chiếu ảnh với Cloudinary
    rect rgb(230, 247, 239)
        Note over M,DB: Cùng một transaction
        M->>DB: Đổi trạng thái pending thành ready
        M->>DB: Thêm image.confirm vào audit_outbox
        DB-->>M: Commit thành công
    end
    par Trả kết quả upload
        M-->>BFF: Ảnh đã sẵn sàng
        BFF-->>User: Xác nhận thành công
    and Worker chuyển nhật ký
        M->>DB: Lấy sự kiện đến hạn gửi
        M->>K: audit.event.submitted.v1
        K->>A: Chuyển sự kiện
        A->>Log: Lưu vào audit_events
        A->>K: audit.event.receipt.v1
        K->>M: Phản hồi stored
        M->>DB: Xóa sự kiện đã được xác nhận khỏi audit_outbox
    end
```

**Media có thể trả kết quả ngay sau khi transaction thành công.** Worker chạy độc lập nên ảnh có thể sẵn sàng trước khi nhật ký xuất hiện trên dashboard.

## Đọc source theo một sự kiện

### 1. BFF chuyển yêu cầu đến Media

[BFF · confirmUpload](../../server/apps/bff/src/app/modules/media/controllers/media.controller.ts#L98) nhận `POST /media/uploads/:mediaId/confirm` và gọi Media qua gRPC. Tại [MediaService.confirmUpload](../../server/apps/media/src/app/modules/media/services/media.service.ts#L70), tìm lời gọi `markReady()`. Media truyền vào mã ảnh, mã chủ phiên, thông tin ảnh đã kiểm tra và `processId` của yêu cầu.

Nếu ảnh đã ở trạng thái `ready`, Media trả lại kết quả cũ ngay. Yêu cầu xác nhận lại không tạo thêm nhật ký.

### 2. Media ghi thay đổi và sự kiện trong cùng giao dịch

Trong [MediaRepository.markReady](../../server/apps/media/src/app/modules/media/repositories/media.repository.ts#L40), chú ý điều kiện `status: 'pending'` của `findOneAndUpdate`. Nếu hai yêu cầu đến đồng thời, chỉ yêu cầu thực sự đổi trạng thái mới đi tiếp đến `this.audit.enqueueMany()`.

Hai thao tác dùng cùng `session`. [MongoAuditDelivery.enqueueMany](../../server/libs/audit-delivery/src/lib/mongo.ts#L38) lưu sự kiện vào `audit_outbox`, nơi Media giữ các mục chờ gửi. Nếu ghi sự kiện thất bại, thay đổi trạng thái ảnh cũng được hoàn tác.

| Trường                   | Giá trị trong ví dụ                                  |
| ------------------------ | ---------------------------------------------------- |
| `eventId`                | UUID của sự kiện, giữ nguyên qua các lần gửi lại     |
| `processId`              | Mã xử lý chung để tìm các sự kiện thuộc cùng yêu cầu |
| `source`, `action`       | `media`, `image.confirm`                             |
| `actor`                  | Loại `staff` và mã người dùng sở hữu phiên upload    |
| `target`                 | Loại `image` và mã ảnh `mediaId`                     |
| `changes.details.fields` | Trường `status` đổi từ `pending` sang `ready`        |
| `occurredAt`             | Thời điểm cập nhật ảnh, lấy từ `ready.updatedAt`     |

[Khai báo image.confirm](../../server/libs/constants/src/lib/audit/media.ts) quy định các giá trị trạng thái được phép ghi và nhãn tiếng Việt, tiếng Anh. Sự kiện chỉ mô tả thay đổi trạng thái, không chứa nội dung ảnh hay chữ ký upload.

### 3. Worker gửi sự kiện lên Kafka

[MediaAuditWorker](../../server/apps/media/src/app/modules/media/services/media-audit.worker.ts#L20) khởi động khi ứng dụng bật chức năng gửi Kafka. Worker dùng [claim](../../server/libs/audit-delivery/src/lib/mongo.ts#L47) để lấy mục đến hạn rồi gọi [kafka.publish](../../server/libs/audit-delivery/src/lib/delivery.ts#L57).

```ts
kafka.publish(
  auditSubmitted,
  { event },
  {
    key: auditMessageKey(event),
    messageId: event.eventId,
    processId: event.processId,
  },
);
```

Trong [khai báo topic](../../server/libs/audit-delivery/src/lib/topics.ts), `auditSubmitted` ứng với `audit.event.submitted.v1`. Khóa Kafka là mã ảnh. Sau khi broker nhận sự kiện, Media vẫn giữ mục chờ và lên lịch gửi lại nếu thiếu xác nhận từ Audit.

### 4. Audit nhận, kiểm tra và lưu nhật ký

Tìm `@KafkaEvent(auditSubmitted)` trong [AuditSubmissionConsumer.receive](../../server/apps/audit/src/app/modules/audit/consumers/audit-submission.consumer.ts#L29). Consumer đối chiếu nguồn, mã sự kiện, mã xử lý và khóa Kafka với dữ liệu trong sự kiện.

[AuditService.appendAuditEvent](../../server/apps/audit/src/app/modules/audit/services/audit.service.ts#L17) chuẩn hóa dữ liệu rồi gọi [AuditRepository.create](../../server/apps/audit/src/app/modules/audit/repositories/audit.repository.ts#L63) để lưu vào `audit_events`. Từ thời điểm này, dashboard có thể tra cứu nhật ký kể cả khi Media chưa nhận được xác nhận.

### 5. Audit gửi xác nhận về Media

[Audit phát phản hồi](../../server/apps/audit/src/app/modules/audit/consumers/audit-submission.consumer.ts#L57) lên `audit.event.receipt.v1`. [MediaAuditWorker.receive](../../server/apps/media/src/app/modules/media/services/media-audit.worker.ts#L47) gọi [MongoAuditDelivery.accept](../../server/libs/audit-delivery/src/lib/mongo.ts#L72) để kiểm tra nguồn phản hồi, các mã liên kết, khóa Kafka và mã băm nội dung (`digest`).

| Tình huống                                                                         | Kết quả                                                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Audit lưu thành công hoặc đã có cùng `eventId` và nội dung                         | Audit trả `stored`. Media xóa mục chờ khi phản hồi khớp.                        |
| Audit đã lưu nhưng phản hồi bị mất                                                 | Media gửi lại cùng `eventId`. Audit xác nhận lại, dashboard vẫn chỉ có một mục. |
| Kafka gián đoạn hoặc Audit tạm thời không lưu được                                 | Media giữ mục chờ và thử lại với thời gian chờ tăng dần.                        |
| Dữ liệu bị Audit từ chối (`invalid`) hoặc cùng mã nhưng khác nội dung (`conflict`) | Media đánh dấu lỗi, dừng gửi tự động và giữ bản ghi để kiểm tra.                |

## Đọc nhật ký trên dashboard

Khi mở `/dashboard/audit-logs`, dashboard truy vấn dữ liệu đã lưu qua HTTP và gRPC. Kafka chỉ tham gia luồng ghi và xác nhận.

1. [Frontend](../../client/features/audit-logs/audit-logs.api.ts#L53) gửi `GET /audit/events` cùng bộ lọc.
2. [BFF](../../server/apps/bff/src/app/modules/audit/controllers/audit.controller.ts#L45) kiểm tra quyền và gọi [Audit qua gRPC](../../server/apps/audit/src/app/modules/audit/controllers/audit.controller.ts#L19).
3. [AuditService.listAuditEvents](../../server/apps/audit/src/app/modules/audit/services/audit.service.ts#L42) chuẩn hóa truy vấn. [AuditRepository.listPage](../../server/apps/audit/src/app/modules/audit/repositories/audit.repository.ts#L101) đọc một trang kết quả từ MongoDB.

## Theo dõi một lần upload trên máy local

1. Kiểm tra BFF, Media và Audit đang chạy với [cấu hình Kafka local](../../server/README.md#kafka-local). Nếu cần xem message, chạy `docker compose -f docker-compose.provider.yaml up -d kafbat-ui` từ thư mục `server`.
2. Dùng tài khoản nhân viên upload một ảnh mới. Trong tab Network của trình duyệt, lấy `mediaId` từ đường dẫn yêu cầu xác nhận.
3. Trên `/dashboard/audit-logs`, tìm theo `mediaId`. Mở mục **Xác nhận ảnh** và kiểm tra trạng thái **Chờ xác nhận → Sẵn sàng**.
4. Trong [Kafbat UI](http://127.0.0.1:8080), chọn **Topics → audit.event.submitted.v1 → Messages**. Tìm message có khóa bằng `mediaId`, kiểm tra `action` là `image.confirm` và lấy `eventId`.
5. Mở **audit.event.receipt.v1 → Messages**. Tìm phản hồi có cùng `eventId`, nguồn nhận `media` và kết quả `stored`. Dùng `processId` ở sự kiện gốc để tìm lại cả luồng trên dashboard.
6. Khi xem xong, chạy `docker compose -f docker-compose.provider.yaml stop kafbat-ui` để giải phóng RAM. Broker vẫn hoạt động.

Nếu dashboard chưa có nhật ký, kiểm tra mục chờ theo `eventId` trong `audit_outbox` của Media. Mục chờ có thể đã bị xóa ngay sau khi nhận `stored`. Khi đó hãy đối chiếu với `audit_events` của Audit và hai topic trên.
