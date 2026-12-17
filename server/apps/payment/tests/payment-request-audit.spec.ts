import { randomUUID } from 'node:crypto';

import { firstValueFrom } from 'rxjs';

import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import {
  createPaymentRequest,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'];
const describeAudit =
  mongoUri && process.env['PAYMENT_TEST_DATABASE_URL']
    ? describe
    : describe.skip;

describeAudit('Payment request audit through BFF', () => {
  const history = new AuditHistoryFixture(mongoUri ?? '');
  const kafka = new PaymentKafkaFixture();
  const fixture = new PaymentFixture({}, kafka);

  beforeAll(async () => {
    await history.start();
    await kafka.createTopic(kafka.topics.cancelled);
    await kafka.createTopic(kafka.topics.expired);
    await kafka.createTopic(kafka.topics.reconciliationRequired);
    await kafka.createTopic(kafka.topics.succeeded);
    fixture.producerOptions = {
      mode: 'BOTH',
      enabled: false,
      startPosition: 'EARLIEST',
    };
    await fixture.start();
  }, 40000);

  afterAll(async () => {
    await fixture.close();
    await kafka.close();
    await history.close();
  }, 30000);

  it('delivers each change once after recovery and separates a replacement by code', async () => {
    const request = createPaymentRequest({
      description: 'private-note-123',
      amount: 9876543,
    });
    const original = await fixture.create(request);
    await fixture.create(request);

    const cancel = () =>
      firstValueFrom(
        fixture.rpc.cancelPayment({ paymentId: original.paymentId }),
      );
    await cancel();
    await cancel();

    const replacement = await fixture.create({
      ...request,
      idempotencyKey: randomUUID(),
    });
    const pending = await fixture.pendingAudit();

    expect(pending).toHaveLength(3);
    expect(JSON.stringify(pending)).not.toMatch(
      /private-note|9876543|MOCK|0000000000|accountNumber|bankTransfer|description|referenceId/,
    );
    expect(await history.events(original.paymentCode)).toEqual([]);

    fixture.producerOptions.enabled = true;
    await fixture.restart();
    await waitForKafka(
      async () => !(await fixture.pendingAudit()).length,
      20000,
    );

    const events = await history.events(original.paymentCode);

    expect(events).toHaveLength(2);
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'payment.create' }),
        expect.objectContaining({
          action: 'payment.cancel',
          actor: expect.objectContaining({ type: 'system' }),
          changes: expect.objectContaining({
            details: {
              fields: [
                { name: 'status', before: 'PENDING', after: 'CANCELLED' },
                { name: 'reason', after: 'CALLER_REQUEST' },
              ],
            },
          }),
        }),
      ]),
    );
    expect(await history.events(replacement.paymentCode)).toMatchObject([
      {
        action: 'payment.create',
        target: { id: replacement.paymentId, code: replacement.paymentCode },
      },
    ]);
  }, 40000);

  it('shows a single unmatched transfer by internal ID without provider details', async () => {
    if (!fixture.producerOptions.enabled) {
      fixture.producerOptions.enabled = true;
      await fixture.restart();
    }

    const payment = await fixture.create(createPaymentRequest());
    const transfer = fixture.transfer(payment, {
      amount: 7654321,
      content: 'private-transfer-note',
      providerTransactionId: 'sensitive-reference',
    });
    const processId = randomUUID();
    const receipt = await fixture.receive(transfer, processId);
    await fixture.receive(transfer);

    await waitForKafka(
      async () => !(await fixture.pendingAudit()).length,
      20000,
    );

    const events = await history.events(receipt.transactionId);

    expect(events).toMatchObject([
      {
        action: 'transaction.receive',
        processId,
        actor: { type: 'system' },
        target: { type: 'transaction', id: receipt.transactionId },
        changes: {
          details: {
            fields: [
              { name: 'status', after: 'RECONCILIATION_REQUIRED' },
              { name: 'reason', after: 'MISSING_CODE' },
            ],
          },
        },
      },
    ]);
    expect(JSON.stringify(events)).not.toMatch(
      /7654321|private-transfer-note|sensitive-reference|MOCK|0000000000|accountNumber|bankCode|amount/,
    );
  }, 30000);

  it('retains a rejected event without a target as a permanent failure', async () => {
    if (!fixture.producerOptions.enabled) {
      fixture.producerOptions.enabled = true;
      await fixture.restart();
    }

    const eventId = randomUUID();

    await fixture.insertAuditWithoutTarget(eventId);
    await waitForKafka(
      async () => (await fixture.auditFailure(eventId)) === 'invalid',
      20000,
    );
  }, 30000);
});
