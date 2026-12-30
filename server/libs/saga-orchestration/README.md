# Tích hợp Saga vào service NestJS

Service sở hữu quy trình khai báo các bước và chọn kho lưu tiến độ. Ví dụ [giữ chỗ khứ hồi](tests/round-trip.ts) giữ ghế A1 chiều đi, B2 chiều về rồi yêu cầu thanh toán. Chỉ các [kiểm thử](tests/round-trip.spec.ts) chạy ví dụ này. Booking đăng ký [worker và các định nghĩa riêng](../../apps/booking/src/app/modules/reservation/sagas/booking-saga.providers.ts).

## Chạy thử

Từ `server/`, dùng phiên bản Node.js trong [package.json](../../package.json) và chạy `npm ci` nếu chưa cài dependency. Chỉ cần PostgreSQL và MongoDB replica set. Bên giữ chỗ và bên thanh toán được mô phỏng trong bộ nhớ, không cần Kafka hay cổng thanh toán.

Dưới đây là lệnh PowerShell với thông tin local mặc định của [Compose](../../docker-compose.provider.yaml). Điều chỉnh URL nếu đã đổi tài khoản. **Chỉ dùng môi trường thử nghiệm**. Mỗi ca [tạo rồi xóa](tests/saga-fixture.ts) một schema PostgreSQL hoặc database MongoDB tên ngẫu nhiên, nên tài khoản thử nghiệm cần các quyền này.

```powershell
docker compose -f docker-compose.provider.yaml up -d --wait postgres mongodb
$env:SAGA_TEST_POSTGRES_URL = 'postgresql://postgres:password@127.0.0.1:5432/backend_app'
$env:SAGA_TEST_MONGO_URL = 'mongodb://root:password@127.0.0.1:27017/?authSource=admin&replicaSet=rs0&directConnection=true'
node --experimental-vm-modules node_modules/jest/bin/jest.js --config libs/saga-orchestration/jest.config.cts --runInBand --runTestsByPath libs/saga-orchestration/tests/round-trip.spec.ts --verbose
```

Kiểm tra đủ 8 ca thành công, mỗi kho 4 ca. Jest bỏ qua kho thiếu URL. Để chạy toàn bộ thư viện, bỏ phần từ `--runTestsByPath` trở đi.

| Tình huống                                                       | Kết quả quan sát                                                                          |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Dừng và mở lại module khi chờ, sau đó nhận thanh toán thành công | Hạn chờ giữ nguyên, chỉ gửi một lệnh thanh toán, giữ cả hai ghế.                          |
| Thanh toán bị từ chối                                            | Nhả B2 rồi A1, kết thúc ở `compensated`.                                                  |
| Đã thu tiền nhưng mất phản hồi                                   | Gửi hai lần cùng khóa, chỉ trừ tiền một lần. Giữ cả hai ghế đến khi xác nhận biên nhận.   |
| Nhả B2 xong nhưng phía giữ chỗ từ chối nhả A1                    | Dừng ở `compensation_failed`. Sau khi xử lý nguyên nhân và khởi động lại, chỉ thử nhả A1. |

## Đăng ký kho và worker

Dùng kết nối đang mở của service. Chạy `install()` trong bước chuẩn bị cơ sở dữ liệu trước khi nhận việc. Module không tự chạy migration. Chọn một trong hai mẫu sau.

```ts
import { PostgresSagaOrchestrationRepository } from '@common/saga-orchestration';

const repository = new PostgresSagaOrchestrationRepository(dataSource);
await repository.install();
```

[PostgreSQL](src/lib/postgres-saga-orchestration.repository.ts) dùng TypeORM `DataSource`, tạo bảng `saga_runs` với khóa chính `id`, trạng thái JSONB, chỉ mục theo hạn xử lý, hạn dọn và chỉ mục duy nhất theo phạm vi khóa khởi tạo. Dùng cùng `search_path` khi cài và khi chạy.

```ts
import { MongoSagaOrchestrationRepository } from '@common/saga-orchestration';

const repository = new MongoSagaOrchestrationRepository(connection);
await repository.install();
```

[MongoDB](src/lib/mongo-saga-orchestration.repository.ts) dùng Mongoose `Connection`, tạo collection `saga_runs` qua các chỉ mục `id` duy nhất, `dueAt`, `expiresAt` và `startScope` duy nhất khi có trường này. MongoDB cần hỗ trợ giao dịch.

Tạo định nghĩa trong service theo [mẫu `createRoundTrip`](tests/round-trip.ts), import qua alias `@<app>/...` của service. Ví dụ dưới đây giả sử đã có `repository` và `client` thực hiện các lệnh trước lúc khởi tạo NestJS. Dùng cùng đối tượng `trip` để đăng ký và gọi `start`.

```ts
import { Module } from '@nestjs/common';
import { SagaOrchestrationModule } from '@common/saga-orchestration';

export const trip = createRoundTrip(client);

@Module({
  imports: [
    SagaOrchestrationModule.forRoot({
      repository,
      definitions: [trip],
      worker: { pollIntervalMs: 1000 },
    }),
  ],
})
export class AppModule {}
```

Khai báo `SagaOrchestrationService` từ `@common/saga-orchestration` trong constructor của provider cần gọi Saga. NestJS bắt đầu quét khi khởi tạo module và dừng khi gọi `await app.close()`. Bật `app.enableShutdownHooks()` nếu cần xử lý tín hiệu dừng tiến trình. Đóng kết nối do service quản lý sau khi worker dừng. Bỏ tùy chọn `worker` để tự gọi `await worker.runDue()` qua `SagaOrchestrationWorker`. Mỗi lượt xử lý tối đa một bước cho mỗi lần chạy đến hạn.

## Tạo cùng giao dịch nghiệp vụ

Trong ví dụ dưới, `saveOrder` ghi đơn theo khóa nghiệp vụ, dùng chính giao dịch được truyền vào. Với PostgreSQL, `database` là `dataSource`, `transaction` là `EntityManager`. Với MongoDB, dùng `connection` và truyền `ClientSession` vào thao tác ghi qua `{ session: transaction }`. [Ví dụ giao dịch trên cả hai kho](tests/transactional-start.spec.ts).

```ts
const runId = await database.transaction(async (transaction) => {
  await saveOrder(orderId, input, transaction);

  return saga.start(trip, input, {
    transaction,
    idempotency: { subject: customerId, key: orderId },
  });
});
```

Worker chỉ thấy Saga sau khi commit. Nếu giao dịch bị hủy, cả hai thay đổi đều bị hủy. Không phát lệnh bên ngoài trong giao dịch. Cùng tên quy trình, chủ thể, khóa và đầu vào trả về mã cũ, kể cả khi đổi phiên bản. Đổi đầu vào gây `SagaStartConflictError`. Service tự chống trùng cho phần ghi đơn và lấy chủ thể từ danh tính đã xác thực.

## Điều phối công việc theo nhóm

Đăng ký cả định nghĩa cha và con. Gọi `startGroup` trong giao dịch khởi tạo, với khóa riêng cho mỗi việc con. Gửi lại cùng danh sách dù khác thứ tự vẫn trả về mã cha cũ. Nếu thay đổi thành viên hoặc đầu vào với cùng khóa khởi tạo, thư viện báo `SagaStartConflictError`.

```ts
const parentId = await saga.startGroup(
  batch,
  { batchId },
  {
    transaction,
    idempotency: { subject: operatorId, key: batchId },
    groupKey: resourceId,
    childDefinition: item,
    children: itemIds.map((id) => ({ key: id, input: { id } })),
  },
);
```

`saga.inspect(parentId)` trả về tổng số việc `childCount` và số việc chưa thành công `pendingChildren`. Mỗi con trong `await saga.children(parentId)` có `parentId`, `childKey`, `groupKey` và tiến độ riêng. Worker chạy bước đầu tiên của cha sau khi tất cả con thành công, hoặc ngay khi nhóm rỗng. Khi một con chờ xử lý lỗi, các con khác vẫn chạy. Lịch sử con được giữ đến khi hết hạn lưu lịch sử của cha.

Bật `worker: {}` để quét mặc định mỗi giây. Đổi chu kỳ bằng `worker.pollIntervalMs`. Các tùy chọn cấp module `batchSize`, `concurrency` và `groupConcurrency` lần lượt mặc định là 50 lần chạy mỗi lượt, 10 lần chạy đồng thời mỗi worker và 5 con cùng `groupKey` trong số đó. Lệnh `runIfDue` dùng chung giới hạn đồng thời với `runDue`. [Ví dụ trên cả hai kho](tests/group.spec.ts).

## Khai báo quy trình khác

- Dùng `SagaDefinition<Input, Result>` như ví dụ hoặc [`SagaSequence`](tests/sequence.spec.ts) khi mỗi bước có kiểu kết quả riêng. Đặt tên bước duy nhất, trả kết quả trong `execute` và đọc kết quả trước đó qua `results`. Bước có `when` trả `false` bị bỏ qua. Khai báo `compensate.execute` để bù bằng `result` của chính bước đã thành công. Khi xác nhận thất bại, worker bù theo thứ tự ngược.
- Thêm định nghĩa vào `definitions`. Khi đổi hành vi, tăng `version` và giữ các [phiên bản cũ](tests/definition-version.spec.ts) còn lần chạy dang dở trên các tiến trình xử lý và nhận tín hiệu.
- Đặt `timeoutMs` riêng cho bước tiến và bước bù, tính từ lần thử đầu, kể cả thời gian chờ tín hiệu. Đặt `leaseMs` của module đủ cho lệnh đồng bộ, mặc định 30 giây. Khi hết quyền xử lý hoặc tắt worker, lệnh bên ngoài vẫn có thể hoàn tất.
- Khi ghi kết quả lệnh, bù trừ hoặc xác minh, kho kiểm tra lại phiên bản dữ liệu và thời hạn xử lý sau khi lấy khóa ghi. Đồng bộ đồng hồ của service và cơ sở dữ liệu. Chỉ truyền `now` để điều khiển thời gian trong kiểm thử.
- Truyền `commandKey` cho bên nhận. Mỗi lệnh tiến và lệnh bù có khóa riêng, giữ nguyên qua các lần thử. Chỉ bật `retry: { safe: true }` khi bên nhận bảo đảm chống trùng suốt thời gian có thể gửi lại, kể cả khi phục hồi. Chỉ một tầng tự thử lại. Mặc định tối đa 3 lần tính cả lần đầu khi bật retry. Khoảng chờ bắt đầu từ 1 giây và tăng gấp đôi đến giới hạn `maxRetryDelayMs` của module, mặc định 60 giây. Worker bỏ qua lần thử tiếp theo nếu đã chạm hạn của bước. Ví dụ giới hạn thanh toán ở 2 lần.
- Khi worker mất quyền xử lý giữa chừng, áp dụng cùng chính sách `onUnknown` như lúc mất phản hồi, kể cả với bước bù. Chỉ `'resend'` cho phép tự gửi lại khi còn hạn, còn lượt và có `retry.safe`. Bước bù mặc định dừng để đối soát.

| Kết quả lệnh                             | Xử lý                                                                                                                                                                                                                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Từ chối dứt khoát                        | Ném `SagaRejectedError`.                                                                                                                                                                                                                                                         |
| Chắc chắn chưa thực hiện, có thể thử lại | Ném `SagaTransientError`. Hết lượt hoặc hết hạn thì bước thất bại.                                                                                                                                                                                                               |
| Có thể đã thực hiện nhưng mất phản hồi   | Với lỗi chưa rõ, `onUnknown: 'reconcile'` dừng chờ đối soát. `'resend'` cho phép gửi lại cùng khóa khi retry an toàn, còn lượt và còn hạn. Hoặc dùng [`{ verify }`](tests/reconciliation.spec.ts) để tra cứu chỉ đọc và trả về `succeeded` kèm kết quả, `failed` hoặc `unknown`. |
| Đã gửi, kết quả đến sau                  | Trả `WAIT_FOR_SIGNAL`. Hết hạn chờ thì xác minh hoặc đối soát. Không tự suy ra khách chưa trả tiền.                                                                                                                                                                              |

## Nhận tín hiệu và đối soát

Service kiểm tra quyền theo chủ thể cho mọi thao tác. Trước khi gọi `signal`, xác thực nguồn, đối chiếu mã giao dịch với lần chạy và bước, kiểm tra nội dung và giữ nguyên `signalId` khi gửi lại.

Để nhận tín hiệu ngay cả khi worker chưa kịp ghi trạng thái chờ, chuyển `signalToken` từ `execute` cho bên nhận như trong [ví dụ thanh toán](tests/round-trip.ts). Bên nhận gửi lại mã này cùng tín hiệu. Mỗi lần thử có mã riêng, kho chỉ lưu giá trị băm để kiểm tra. Nếu worker mới nhận quyền xử lý mà chưa phát lệnh, tín hiệu thiếu mã hoặc sai mã sẽ bị từ chối.

```ts
const accepted = await saga.signal({
  runId,
  step: 'charge',
  signalId: event.id,
  signalToken: event.signalToken,
  status: 'succeeded',
  result: event.receipt,
});

const run = await saga.inspect(runId);
```

Có thể bỏ `signalToken` khi bước đã vào `waiting` hoặc đã ghi nhận mất phản hồi và đang chờ gửi lại hay đang gửi lại cùng lệnh. Biên nhận còn hạn đến trong lúc chờ gửi lại sẽ hủy lượt gửi tiếp theo.

Khi bị từ chối, truyền `status: 'rejected'` và bỏ `result`. `false` nghĩa là tín hiệu không được áp dụng. Bản trùng bị bỏ qua, tín hiệu muộn hoặc mâu thuẫn có thể để lại dấu vết trong `signalTraces`.

`inspect` trả về `null` nếu không tìm thấy. Xem `run.status`, tìm bước trong `run.steps` rồi kiểm tra `attempts`, `deadlineAt` và `unknownReason` của bước hoặc phần `compensation`. Hai ví dụ sau là hai tình huống độc lập trong [kiểm thử khứ hồi](tests/round-trip.spec.ts).

```ts
if (run?.status === 'reconciling') {
  await saga.confirm({
    runId,
    revision: run.revision,
    actor,
    reason: 'Đã đối chiếu biên nhận với sao kê',
    step: 'charge',
    direction: 'execute',
    outcome: 'succeeded',
    result: receipt,
  });
}

if (run?.status === 'compensation_failed') {
  await saga.retryCompensation({
    runId,
    revision: run.revision,
    actor,
    reason: 'Nhà cung cấp đã cho phép nhả ghế A1',
    step: 'outbound',
  });
}
```

Với bước đồng bộ cho phép gửi lại cùng khóa sau khi hết lượt tự động, khai báo `retry: { safe: true, manual: true }` và `onUnknown: 'resend'`. Bước dừng ở `reconciling` và giữ tiến độ cho tới khi người có quyền gọi `saga.retry({ runId, step, revision, actor, reason })`. Lần thử mới dùng lại khóa lệnh, cộng tiếp số lần thử và có thời gian thực thi riêng. Service vẫn phải kiểm tra hạn nghiệp vụ ban đầu. Không bật tùy chọn này cho giao dịch cần xác minh trước khi gửi lại. Truyền giao dịch lưu nhật ký vào tham số thứ hai của `retry`, `retryCompensation` hoặc `confirm` để cùng ghi nhận hoặc cùng hoàn tác.

Chỉ xác nhận khi đã kiểm chứng kết quả. Với thất bại dùng `outcome: 'failed'`, với bước bù dùng `direction: 'compensate'`. Cả hai trường hợp đều bỏ `result`. Lấy `actor` từ danh tính đã xác thực của người vận hành có quyền can thiệp. Nếu trả về `false`, đọc lại tiến độ trước khi quyết định, vì trạng thái hoặc `revision` có thể đã đổi. Thư viện lưu các can thiệp đã chấp nhận trong `interventions`.

Giới hạn quyền đọc lịch sử vì dữ liệu có thể chứa đầu vào và kết quả. Log chuyển trạng thái chỉ có mã lần chạy, tên bước, chiều xử lý và trạng thái. Mặc định giữ lịch sử và khóa khởi tạo 30 ngày sau `succeeded`, `failed` hoặc `compensated`. Đổi bằng `retentionMs` trên định nghĩa. Worker tự động dọn theo lô, còn khi chạy thủ công gọi `await worker.cleanup()` để xóa tối đa 50 lần chạy hết hạn. Sau khi xóa có thể dùng lại khóa.

[Đặc tả Saga](../../../documents/specs/saga.md) · [Quyết định kiến trúc](../../../documents/adr/0005-saga-orchestration.md)
