# Thư viện Kafka dùng chung

Dùng `@common/kafka` để gửi lệnh nghiệp vụ cho một nhóm chịu trách nhiệm hoặc phát sự kiện cho nhiều nhóm đọc độc lập. Bật Kafka local và chạy Kafka Init trước khi dùng module. Khi thêm topic, cập nhật danh sách để Kafka Init tạo topic nghiệp vụ, DLT và replay cho từng group. Module tắt tự tạo topic. [Hướng dẫn Kafka local](../../README.md#kafka-local)

## Đăng ký trong NestJS

Đăng ký `KafkaModule` một lần ở module gốc. Module nghiệp vụ inject `KafkaService` để gửi và đăng ký các class có handler trong `providers`. Mỗi service khai báo `clientId` khi đăng ký module và thêm `groupId` nếu nhận thông điệp. Các instance của cùng service dùng chung group. Các service cần nhận sự kiện độc lập dùng group riêng. Ví dụ Booking đọc cấu hình kết nối từ môi trường.

```dotenv
KAFKA_ENABLED=true
KAFKA_REQUIRED=false
KAFKA_BROKERS=127.0.0.1:9092
KAFKA_MODE=BOTH
```

```ts
import { Module } from '@nestjs/common';

import {
  KAFKA_CONFIG,
  KafkaConfiguration,
} from '@common/configuration/kafka.config';
import { KafkaModule } from '@common/kafka';

@Module({
  providers: [
    {
      provide: KAFKA_CONFIG,
      useFactory: () =>
        new KafkaConfiguration({ clientId: 'booking', groupId: 'booking' }),
    },
  ],
  exports: [KAFKA_CONFIG],
})
class KafkaSettingsModule {}

@Module({
  imports: [
    KafkaModule.forRootAsync({
      imports: [KafkaSettingsModule],
      inject: [KAFKA_CONFIG],
      useFactory: (config: KafkaConfiguration) => ({ ...config }),
    }),
  ],
})
class ExampleModule {}
```

Payment có thể đăng ký trực tiếp với `KafkaModule.forRoot(new KafkaConfiguration({ clientId: 'payment', groupId: 'payment' }))`. `KAFKA_ENABLED` mặc định tắt khi dùng `KafkaConfiguration`. Với Kafka tùy chọn, chức năng độc lập vẫn hoạt động khi broker gián đoạn và bên gửi nhận lỗi. `KafkaHealthService.check()` cho biết trạng thái kết nối. [Cấu hình TLS, SASL và health check](../../README.md#kafka-với-tls-và-sasl)

| Chế độ     | Trách nhiệm                                                  | Thiết lập group            |
| ---------- | ------------------------------------------------------------ | -------------------------- |
| `PRODUCER` | Gửi lệnh và phát sự kiện                                     | Có thể bỏ `groupId`        |
| `CONSUMER` | Nhận và xử lý thông điệp, có thể ghi DLT theo chính sách lỗi | Đặt `groupId` cho ứng dụng |
| `BOTH`     | Gửi và nhận, như Payment nhận lệnh rồi phát kết quả          | Đặt `groupId` cho ứng dụng |

Mặc định một group mới đọc từ bản ghi sớm nhất còn giữ. Đặt `startPosition: 'LATEST'` nếu group mới chỉ cần các bản ghi đến sau khi bắt đầu nhận. Khi đã có offset, lần khởi động lại tiếp tục từ vị trí đã commit.

## Khai báo topic và gửi lệnh

Dùng chung DTO có validation ở nơi gửi và nơi nhận. Với lệnh thu tiền, khai báo group `payment` chịu trách nhiệm. Booking và Notification đăng ký `@KafkaEvent(captureResult)` trong hai group riêng. Payment đăng ký `@KafkaCommand(capturePayment)` trong group đã khai báo cho lệnh.

```ts
import { defineKafkaTopic, KafkaService } from '@common/kafka';

import { CapturePaymentDto, CaptureResultDto } from './payment.dto';

export const capturePayment = defineKafkaTopic(
  'payment.command.capture.v1',
  'command',
  CapturePaymentDto,
  'payment',
);
export const captureResult = defineKafkaTopic(
  'payment.event.capture-result.v1',
  'event',
  CaptureResultDto,
);

async function requestPayment(
  kafka: KafkaService,
  processId: string,
): Promise<void> {
  await kafka.sendCommand(
    capturePayment,
    { bookingId: 'booking-42', commandKey: 'capture-42', amount: 150000 },
    {
      key: 'booking-42',
      messageId: 'payment-request-42',
      processId,
    },
  );
}
```

`sendCommand()` xác nhận broker nhận lệnh. Handler nhận payload và `KafkaMessageContext` gồm key, metadata và tín hiệu hủy khi shutdown. Payment ghi nhận kết quả và đợi `KafkaService.publish(captureResult, ...)` thành công trước khi hoàn tất handler. Khi phát sự kiện kết quả, dùng ID sự kiện ổn định, giữ key và `correlationId`, đặt `causationId` thành `messageId` của lệnh. Dùng `messageId` và `commandKey` để phát hiện giao lại cùng thông điệp hoặc gửi lại cùng nghiệp vụ.

Khi gửi từ HTTP, lấy `processId` từ `@ProcessId()` và truyền vào options. Khi gửi từ gRPC, lấy `processId` từ `grpcCallContext(metadata)` và truyền tương tự. Lệnh hoặc sự kiện gửi trong handler Kafka tự kế thừa `processId` của thông điệp đang xử lý, kể cả qua các lời gọi service bất đồng bộ trong handler. `options.processId` được ưu tiên. Nếu gửi ngoài handler và không truyền `processId`, thư viện sinh UUID mới.

## Chạy ví dụ thanh toán

Sau khi bật broker, chạy từ `server`. Test dùng `127.0.0.1:9092` mặc định. Đặt `KAFKA_TEST_BROKERS` trong môi trường của tiến trình nếu dùng broker thử nghiệm khác. `KafkaFixture` tạo topic và group riêng cho mỗi ca. Provider thanh toán cùng kho kết quả mô phỏng tồn tại qua các lần khởi động lại NestJS trong một ca kiểm thử. [Ví dụ Payment](tests/payment-example.ts) · [Các kịch bản](tests/payment-example.spec.ts)

```sh
node --experimental-vm-modules node_modules/jest/bin/jest.js --config libs/kafka/jest.config.cts --runInBand --runTestsByPath libs/kafka/tests/payment-example.spec.ts
```

Thêm `-t '<tên ca>'` để chạy từng tình huống.

| Tên ca để lọc                              | Kết quả quan sát                                                                                                                                                                                                                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `delivers the captured result`             | Một giao dịch được tạo. Cả Booking và Notification nhận kết quả `captured`.                                                                                                                                                                                                            |
| `delivers the declined result`             | Hai nhóm nhận kết quả `declined` sau một lần gọi bên thu tiền. Payment commit offset sau khi nhận xác nhận gửi kết quả.                                                                                                                                                                |
| `redelivers a command after Payment loses` | Kết nối với bên thu tiền bị gián đoạn sau khi tạo giao dịch nên Payment mất biên nhận. Kafka giao lại offset cũ khi Payment khởi động lại. Khi tra cứu chưa khả dụng, Payment giữ offset. Khi đối soát được, Payment phát kết quả gốc và xử lý lệnh trùng với tổng cộng một giao dịch. |
| `Booking through retry`                    | Notification lỗi tạm thời rồi thành công ở lần thứ hai. Booking nhận kết quả một lần.                                                                                                                                                                                                  |
| `Booking through replay`                   | Notification hết bốn lượt, ghi DLT và nhận lại kết quả qua topic replay riêng. Booking nhận kết quả một lần.                                                                                                                                                                           |

## Chạy ví dụ giữ chỗ với Saga

Ví dụ dùng lại Payment với Kafka thật và lưu tiến độ Saga trong PostgreSQL. Booking giữ chỗ rồi gửi lệnh chứa `runId`, `step`, `commandKey` và `signalToken` trước khi trả `WAIT_FOR_SIGNAL`. Consumer Booking đối chiếu kết quả với lệnh đã gửi, lấy `messageId` của sự kiện làm `signalId` rồi gọi `SagaOrchestrationService.signal()`. Kết nối giữa hai module chỉ nằm trong [kiểm thử](tests/payment-saga.spec.ts). [API Saga](../saga-orchestration/README.md#nhận-tín-hiệu-và-đối-soát)

Bật broker như ở ví dụ thanh toán. Dùng PostgreSQL thử nghiệm với tài khoản có quyền tạo và xóa schema. Mỗi ca tự tạo và xóa một schema riêng. Chạy từ `server` bằng PowerShell và điều chỉnh URL theo cấu hình local. Jest bỏ qua bốn ca khi thiếu `SAGA_TEST_POSTGRES_URL`.

```powershell
docker compose -f docker-compose.provider.yaml up -d --wait postgres
$env:SAGA_TEST_POSTGRES_URL = 'postgresql://postgres:password@127.0.0.1:5432/backend_app'
node --experimental-vm-modules node_modules/jest/bin/jest.js --config libs/kafka/jest.config.cts --runInBand --runTestsByPath libs/kafka/tests/payment-saga.spec.ts --verbose
```

Đối chiếu trạng thái và `signalTraces` bằng `SagaOrchestrationService.inspect(runId)`. Các ca đếm riêng lượt giữ chỗ, nhả chỗ, gọi bên thu tiền và giao dịch thực tế.

| Tình huống                                   | Kết quả quan sát                                                                                                                                                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kết quả đến khi bước thu tiền đang `running` | Saga nhận tín hiệu sớm, kết thúc `succeeded` và giữ chỗ sau đúng một giao dịch.                                                                                                           |
| Kết quả từ chối đến khi Saga đang `waiting`  | Saga chuyển sang `compensated` và nhả chỗ một lần. Bản gửi lại y hệt được bỏ qua, kết quả mâu thuẫn được ghi một dấu vết `conflict`.                                                      |
| Kết quả đến đúng hạn chờ                     | Saga ghi dấu vết `late`, chuyển sang `reconciling` và tiếp tục giữ chỗ.                                                                                                                   |
| Payment đã thu tiền nhưng mất biên nhận      | Saga giữ chỗ qua hạn chờ và chuyển sang `reconciling`. Khi tra cứu được, Payment phát kết quả từ giao dịch ban đầu. Người vận hành xác nhận qua `confirm()` để Saga kết thúc `succeeded`. |

## Phát lại thông điệp Kafka từ DLT

1. Kiểm tra nguyên nhân lỗi và xử lý trước khi phát lại. Dùng Kafbat UI hoặc công cụ đọc Kafka để lấy tên `<topic>.<groupId>.dlt`, partition và offset của bản ghi cần xử lý.
2. Tạo topic `<topic>.<groupId>.replay` cho các handler của ứng dụng nhận. Đặt `consumeReplay: true` trong `KafkaModule.forRoot()` hoặc giá trị trả về của `forRootAsync()`. Mỗi group đăng ký topic replay của chính nó. Group đọc replay từ bản ghi sớm nhất còn lưu khi chưa có offset đã commit. `startPosition` áp dụng cho topic nghiệp vụ.
3. Từ ứng dụng hoặc công cụ NestJS của người vận hành, import các khai báo topic nghiệp vụ liên quan và lấy `KafkaReplayService` từ `@common/kafka`. Tài khoản Kafka cần quyền đọc DLT, tham gia group tạm có tiền tố `manual-replay-` và ghi vào topic replay đích.

```ts
const replay = app.get(KafkaReplayService);
const receipt = await replay.replay({
  topic: 'payment.event.capture-result.v1.booking.dlt',
  partition: 0,
  offset: '42',
});
```

`receipt` xác nhận broker đã nhận thông điệp. Dùng `replayId`, `deadLetter` và `destination` trong receipt để đối chiếu với log `KafkaReplayService`. Kafka giữ nguyên UUID v4 trong log để nối vết với HTTP và gRPC. Các giá trị `messageId` và `processId` có định dạng khác xuất hiện dưới dạng `sha256:<mã hex>` trong log Kafka. Envelope, DLT và receipt giữ giá trị gốc. Khi replay thất bại, `KafkaReplayError.history` và log ghi kết quả, gồm `not-found` khi vị trí đã hết hạn hoặc không tồn tại và `send-failed` khi broker chưa xác nhận gửi.

Thông điệp cũ có thể được replay sau những cập nhật mới hơn. Handler tiếp tục dùng ID gốc và khóa nghiệp vụ để chống trùng. Với `send-failed`, kiểm tra topic đích và kết quả nghiệp vụ trước khi thử lại vì lần gửi có thể đã tới broker.

Nếu handler xử lý bản replay thất bại với chính sách `DEAD_LETTER`, bản ghi DLT mới ghi vị trí trên topic replay. Sau khi xử lý nguyên nhân, người vận hành có thể chọn vị trí DLT mới để replay thủ công vào cùng topic replay. Receipt và log giữ vị trí của lần replay gặp lỗi trong `source`.
