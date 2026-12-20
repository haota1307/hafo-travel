import { createHmac, randomUUID } from 'node:crypto';

import { firstValueFrom } from 'rxjs';

import type { ListTransactionsResponse } from '@common/interfaces/grpc/payment/v1/payment';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';
import { PaymentHttpFixture } from '@payment/test/payment-http-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

function transfer(
  transaction_content: string,
  fields: Record<string, unknown> = {},
) {
  return {
    id: randomUUID(),
    bank_brand_name: 'Vietcombank',
    account_number: '0012345678',
    transaction_date: new Date().toISOString(),
    transfer_type: 'in',
    amount_in: 3_000_000,
    transaction_content,
    code: null,
    reference_number: randomUUID(),
    ...fields,
  };
}

function history(data: object[], page = 1, last = 1) {
  return Response.json({
    status: 'success',
    data,
    meta: {
      pagination: {
        current_page: page,
        last_page: last,
        has_more: page < last,
      },
    },
  });
}

describePayment('Payment history sync', () => {
  const kafka = new PaymentKafkaFixture();
  const post = globalThis.fetch;
  const token = randomUUID();
  const secret = randomUUID();
  const requests: URL[] = [];
  let payment: PaymentFixture;
  let respond: (url: URL) => Response | Promise<Response>;

  beforeAll(async () => {
    await kafka.observe(['succeeded', 'reconciliationRequired']);
  }, 30_000);

  beforeEach(async () => {
    requests.length = 0;
    kafka.messages.length = 0;
    respond = () => history([]);

    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, options) => {
        const url = new URL(String(input));

        if (
          url.origin !== 'https://userapi-sandbox.sepay.vn' ||
          url.pathname !== '/v2/transactions' ||
          new Headers(options?.headers).get('authorization') !==
            'Bearer ' + token
        ) {
          throw new Error('Unexpected history request');
        }

        requests.push(url);

        return respond(url);
      });

    payment = new PaymentFixture(
      {
        PAYMENT_MODE: 'test',
        PAYMENT_TEST_BANK_CODE: 'Vietcombank',
        PAYMENT_TEST_ACCOUNT_NUMBER: '0012345678',
        PAYMENT_TEST_ACCOUNT_NAME: 'TAI KHOAN THU',
        PAYMENT_TEST_WEBHOOK_SECRET: secret,
        PAYMENT_TEST_API_TOKEN: token,
        PAYMENT_SYNC_INTERVAL_MS: '400',
      },
      kafka,
    );
    payment.scheduledSync = true;
    await payment.start();
  }, 30_000);

  afterEach(async () => {
    await payment.close();
    jest.restoreAllMocks();
  }, 30_000);

  afterAll(async () => {
    await kafka.close();
  }, 20_000);

  it('recovers missing webhooks across pages after activation for the receiving account only', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const before = await payment.create(createPaymentRequest());
    const valid = transfer(deposit.paymentCode);
    const missing = transfer('Chuyển khoản');
    const short = transfer(deposit.paymentCode, { amount_in: 2_000_000 });

    respond = ({ searchParams }) => {
      if (searchParams.has('since_id')) {
        return history([]);
      }

      if (searchParams.get('page') === '1') {
        return history(
          [
            transfer(before.paymentCode, {
              transaction_date: '2020-01-01 07:00:00',
            }),
            transfer(before.paymentCode, { bank_brand_name: 'ACB' }),
            transfer(before.paymentCode, { account_number: '0000000000' }),
            transfer(before.paymentCode, { transfer_type: 'out' }),
            missing,
            short,
          ],
          1,
          2,
        );
      }

      return history([valid], 2, 2);
    };

    await waitForKafka(() => kafka.messages.length >= 3);

    expect(
      new Set(kafka.messages.map(({ metadata }) => metadata.processId)).size,
    ).toBe(1);

    const query = requests.find(
      ({ searchParams }) => searchParams.get('page') === '2',
    );
    expect(Object.fromEntries(query?.searchParams ?? [])).toMatchObject({
      transfer_type: 'in',
      bank_brand_name: 'Vietcombank',
      transaction_date_sort: 'asc',
      timestamp_format: 'iso8601',
      transaction_date_from: expect.any(String),
      per_page: '100',
    });
    await expect(payment.get(before.paymentId)).resolves.toEqual(before);
    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    expect(kafka.messages).toHaveLength(3);
    expect(kafka.messages.map(({ payload }) => payload)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          reason: 'MISSING_CODE',
          providerTransactionId: missing.id,
        }),
        expect.objectContaining({
          reason: 'UNDERPAID',
          providerTransactionId: short.id,
        }),
        expect.objectContaining({
          status: 'SUCCEEDED',
          paymentId: deposit.paymentId,
        }),
      ]),
    );
  }, 20_000);

  it('resumes after a failed page using the last completed cursor', async () => {
    const initial = transfer('Initial');
    const first = transfer('First');
    const second = transfer('Second');
    let failed = false;
    let restored = false;

    respond = ({ searchParams }) => {
      const cursor = searchParams.get('since_id');

      if (!cursor) {
        return history([initial]);
      }
      if (cursor !== initial.id) {
        return history([]);
      }
      if (searchParams.get('page') === '1') {
        return history([first], 1, 2);
      }
      if (!restored) {
        failed = true;

        return new Response(null, { status: 503 });
      }

      return history([second], 2, 2);
    };

    await waitForKafka(() => failed && kafka.messages.length >= 2, 10000);
    await payment.restart();
    requests.length = 0;
    restored = true;
    await waitForKafka(
      () =>
        requests.some(
          (url) => url.searchParams.get('since_id') === second.id,
        ) && kafka.messages.length >= 3,
    );

    expect(requests[0].searchParams.get('since_id')).toBe(initial.id);
    expect(kafka.messages).toHaveLength(3);
  }, 20000);

  const staffId = '0123456789abcdef01234567';

  const range = {
    from: '2020-01-01T00:00:00Z',
    to: '2020-01-01T08:00:00+07:00',
  };

  function sync(
    http: PaymentHttpFixture,
    permission = 'payment.sync',
    body = range,
  ) {
    return post(http.base + '/payments/transactions/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + http.transactionToken(permission, staffId),
      },
      body: JSON.stringify(body),
    });
  }

  it('completes manual sync beyond the default RPC deadline', async () => {
    const http = new PaymentHttpFixture();

    await http.start(payment);

    try {
      respond = ({ searchParams }) =>
        searchParams.has('transaction_date_to')
          ? history([], Number(searchParams.get('page')), 30)
          : history([]);

      const response = await sync(http);

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ data: { processed: 0 } });
    } finally {
      await http.close();
    }
  }, 30000);

  it('only allows operators with sync permission to recover transfers before activation', async () => {
    const http = new PaymentHttpFixture();

    await http.start(payment);

    try {
      const old = transfer('Old', { transaction_date: '2020-01-01 07:00:00' });
      respond = ({ searchParams }) =>
        searchParams.has('transaction_date_to')
          ? history([
              old,
              transfer('Earlier', { transaction_date: '2019-12-31T23:59:59Z' }),
              transfer('Later', { transaction_date: '2020-01-01T01:00:01Z' }),
              transfer('Other', {
                transaction_date: old.transaction_date,
                account_number: '0000000000',
              }),
            ])
          : history([]);

      for (const permission of [
        'payment.read',
        'UI:dashboard/payments',
        'payment.reconcile',
      ]) {
        expect((await sync(http, permission)).status).toBe(403);
      }

      const response = await sync(http);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ data: { processed: 1 } });
      await waitForKafka(() => kafka.messages.length >= 1);
      expect(kafka.messages).toMatchObject([
        { payload: { providerTransactionId: old.id } },
      ]);
    } finally {
      await http.close();
    }
  }, 20000);

  it('rejects ambiguous or reversed ranges before querying history', async () => {
    const http = new PaymentHttpFixture();

    await http.start(payment);

    try {
      for (const body of [
        { ...range, from: '2020-01-01T00:00:00' },
        { ...range, to: '2020-01-01T06:59:59+07:00' },
        { ...range, from: '2019-02-29T00:00:00Z' },
      ]) {
        expect((await sync(http, 'payment.sync', body)).status).toBe(400);
      }

      expect(
        requests.some((url) => url.searchParams.has('transaction_date_to')),
      ).toBe(false);
    } finally {
      await http.close();
    }
  }, 20000);

  it('preserves scheduled progress and records a shared transfer once across concurrent and repeated ranges', async () => {
    const http = new PaymentHttpFixture();

    await http.start(payment);
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });

    try {
      const recent = transfer('Recent');
      const old = transfer('Old', { transaction_date: range.from });
      let polling = false;

      respond = async ({ searchParams }) => {
        if (searchParams.has('transaction_date_to')) {
          release();

          return history([recent, old]);
        }
        if (searchParams.has('since_id')) {
          return history([]);
        }

        polling = true;
        await barrier;

        return history([recent]);
      };

      await waitForKafka(() => polling);

      const wide = { ...range, to: new Date().toISOString() };

      for (const body of [wide, wide, range]) {
        expect((await sync(http, 'payment.sync', body)).status).toBe(200);
      }

      requests.length = 0;
      await waitForKafka(
        () =>
          kafka.messages.length >= 2 &&
          requests.some(
            (url) => url.searchParams.get('since_id') === recent.id,
          ),
      );

      const response = await post(http.base + '/payments/transactions', {
        headers: { Authorization: 'Bearer ' + http.readerToken() },
      });
      expect(await response.json()).toMatchObject({
        data: {
          total: 2,
          transactions: expect.arrayContaining(
            [recent.id, old.id].map((providerTransactionId) =>
              expect.objectContaining({ providerTransactionId }),
            ),
          ),
        },
      });
      expect(kafka.messages).toHaveLength(2);
    } finally {
      release();
      await http.close();
    }
  }, 20000);

  async function send(
    row: ReturnType<typeof transfer>,
    referenceCode: string | null = row.reference_number,
    code: string | null = row.code,
  ) {
    const http = new PaymentHttpFixture();

    await http.start(payment);

    try {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const body = JSON.stringify({
        id: 137,
        gateway: row.bank_brand_name,
        accountNumber: row.account_number,
        transactionDate: row.transaction_date,
        transferType: 'in',
        transferAmount: row.amount_in,
        content: row.transaction_content,
        code,
        referenceCode,
      });
      const signature = createHmac('sha256', secret)
        .update(timestamp + '.' + body)
        .digest('hex');

      return await post(http.base + '/payments/webhooks/sepay', {
        method: 'POST',
        body,
        headers: {
          'Content-Type': 'application/json',
          'X-SePay-Timestamp': timestamp,
          'X-SePay-Signature': 'sha256=' + signature,
        },
      });
    } finally {
      await http.close();
    }
  }

  it('keeps two payments separate when the reference, second and amount are identical', async () => {
    const first = await payment.create(createPaymentRequest());
    const second = await payment.create(createPaymentRequest());
    const row = transfer(first.paymentCode);
    const other = {
      ...row,
      id: randomUUID(),
      transaction_content: second.paymentCode,
    };

    expect((await send(row)).status).toBe(200);
    respond = () => history([other, row]);
    await waitForKafka(() => kafka.messages.length >= 2);

    await expect(payment.get(second.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
  }, 20000);

  it.each(['webhook', 'history', 'concurrent'])(
    'records one receipt when history lacks a reference (%s)',
    async (order) => {
      const http = new PaymentHttpFixture();

      await http.start(payment);

      try {
        const deposit = await payment.create(createPaymentRequest());
        const row = transfer(deposit.paymentCode);
        const window = { ...range, to: row.transaction_date };
        respond = ({ searchParams }) =>
          searchParams.has('transaction_date_to')
            ? history([{ ...row, reference_number: null }])
            : history([]);

        if (order === 'webhook') {
          expect((await send(row)).status).toBe(200);
        }
        if (order === 'history') {
          expect((await sync(http, 'payment.sync', window)).status).toBe(200);
        }

        const responses = await Promise.all([
          send(row),
          sync(http, 'payment.sync', window),
        ]);
        expect(responses.map(({ status }) => status)).toEqual([200, 200]);

        const response = await post(http.base + '/payments/transactions', {
          headers: { Authorization: 'Bearer ' + http.readerToken() },
        });
        const { data } = (await response.json()) as {
          data: ListTransactionsResponse;
        };

        expect(data.total).toBe(1);

        const [{ providerTransactionId, transactionId }] = data.transactions;

        if (order === 'history') {
          expect(providerTransactionId).toBe(row.id);
        }
        if (order === 'webhook') {
          expect(providerTransactionId).toBe('137');
        }

        await waitForKafka(() => kafka.messages.length >= 1);
        expect(kafka.messages).toMatchObject([
          { payload: { status: 'SUCCEEDED', paymentId: deposit.paymentId } },
        ]);

        const operations = (await payment.pendingAudit()).filter(
          ({ action }) => action !== 'payment.create',
        );
        const actor =
          providerTransactionId === row.id
            ? { type: 'staff', userId: staffId }
            : { type: 'system' };

        expect(operations).toHaveLength(2);

        const processId = kafka.messages[0].metadata.processId;

        expect(operations).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              action: 'transaction.receive',
              target: { type: 'transaction', id: transactionId },
              actor,
              processId,
              changes: {
                details: {
                  fields: [
                    { name: 'status', after: 'MATCHED' },
                    { name: 'paymentId', after: deposit.paymentId },
                    ...(actor.type === 'staff'
                      ? [{ name: 'operation', after: 'SYNC' }]
                      : []),
                  ],
                },
              },
            }),
            expect.objectContaining({
              action: 'payment.succeed',
              actor,
              processId,
              target: {
                type: 'payment',
                id: deposit.paymentId,
                code: deposit.paymentCode,
              },
            }),
          ]),
        );
      } finally {
        await http.close();
      }
    },
    20000,
  );

  it.each(['webhook', 'history'])(
    'links different provider IDs with %s first and keeps separate deposits sharing a reference',
    async (first) => {
      const deposit = await payment.create(createPaymentRequest());
      const row = transfer(deposit.paymentCode);
      const other = { ...row, id: randomUUID() };

      if (first === 'webhook') {
        expect((await send(row)).status).toBe(200);
      }

      respond = () => history([row, other]);
      await waitForKafka(() => kafka.messages.length >= 2);
      expect((await send(row)).status).toBe(200);
      const sentinel = transfer('After sync');
      respond = () => history([row, other, sentinel]);
      await waitForKafka(() =>
        kafka.messages.some(
          ({ payload }) =>
            'providerTransactionId' in payload &&
            payload.providerTransactionId === sentinel.id,
        ),
      );

      await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
        status: 'SUCCEEDED',
      });
      expect(kafka.messages).toHaveLength(3);
    },
    20000,
  );

  it('flags a late conflicting code once and allows resolution without reversing success', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const other = await payment.create(createPaymentRequest());
    const row = transfer(deposit.paymentCode);

    respond = () => history([row]);
    await waitForKafka(() => kafka.messages.length >= 1);

    for (let attempt = 0; attempt < 2; attempt++) {
      expect(
        (await send(row, row.reference_number, other.paymentCode)).status,
      ).toBe(200);
    }

    const queue = await firstValueFrom(
      payment.rpc.listTransactions({ status: 'RECONCILIATION_REQUIRED' }),
    );

    expect(queue).toMatchObject({
      total: 1,
      transactions: [
        {
          paymentId: deposit.paymentId,
          reason: 'CONFLICTING_CODE',
          code: other.paymentCode,
        },
      ],
    });
    await waitForKafka(() => kafka.messages.length >= 2);
    expect(kafka.messages[1].payload).toMatchObject({
      reason: 'CONFLICTING_CODE',
      paymentId: deposit.paymentId,
    });

    const { transactionId } = queue.transactions[0];
    const changes = (await payment.pendingAudit()).filter(
      ({ target }) => target?.id === transactionId,
    );

    expect(changes).toHaveLength(2);
    expect(changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'transaction.receive',
          actor: { type: 'system' },
        }),
        expect.objectContaining({
          action: 'transaction.requireReconciliation',
          actor: { type: 'system' },
          changes: {
            details: {
              fields: [
                {
                  name: 'status',
                  before: 'MATCHED',
                  after: 'RECONCILIATION_REQUIRED',
                },
                { name: 'reason', after: 'CONFLICTING_CODE' },
              ],
            },
          },
        }),
      ]),
    );

    await firstValueFrom(
      payment.rpc.reconcileTransaction({
        transactionId,
        actorUserId: randomUUID(),
        action: 'RESOLVED',
        reason: 'Verified statement',
      }),
    );
    expect(
      (await send(row, row.reference_number, other.paymentCode)).status,
    ).toBe(200);

    const resolved = await firstValueFrom(
      payment.rpc.listTransactions({ status: 'RECONCILED' }),
    );

    expect(resolved.total).toBe(1);

    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    expect(kafka.messages).toHaveLength(2);
  }, 20000);

  it('does not confirm a code rejected by every matching history record', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const other = await payment.create(createPaymentRequest());
    const row = transfer(deposit.paymentCode);
    const first = { ...row, code: other.paymentCode };
    const second = { ...first, id: randomUUID() };

    respond = ({ searchParams }) =>
      searchParams.has('transaction_date_to')
        ? history([first, second])
        : history([]);

    expect((await send(row, null)).status).toBe(200);

    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);
    const queue = await firstValueFrom(
      payment.rpc.listTransactions({ status: 'RECONCILIATION_REQUIRED' }),
    );

    expect(queue.total).toBe(2);
  }, 20000);

  it('does not copy a conflicting webhook code to another identical deposit', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const other = await payment.create(createPaymentRequest());
    const row = transfer(deposit.paymentCode);
    const second = { ...row, id: randomUUID() };

    respond = ({ searchParams }) =>
      searchParams.has('transaction_date_to')
        ? history([row, second])
        : history([]);

    expect((await send(row, null, other.paymentCode)).status).toBe(200);
    expect((await send(row, null, other.paymentCode)).status).toBe(200);

    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    const result = await firstValueFrom(payment.rpc.listTransactions({}));

    expect(result.total).toBe(2);
    expect(
      result.transactions.filter((item) => item.reason === 'CONFLICTING_CODE'),
    ).toHaveLength(1);
  }, 20000);

  it('keeps a conflicting webhook code for reconciliation during recovery', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const other = await payment.create(createPaymentRequest());
    const row = transfer(deposit.paymentCode);
    respond = ({ searchParams }) =>
      searchParams.has('transaction_date_to') ? history([row]) : history([]);

    expect((await send(row, null, other.paymentCode)).status).toBe(200);
    await waitForKafka(() => kafka.messages.length >= 1);

    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);
    expect(kafka.messages).toMatchObject([
      { payload: { reason: 'CONFLICTING_CODE' } },
    ]);
  }, 20000);

  it('requests a retry without reference until the history identifies the transfer', async () => {
    const deposit = await payment.create(createPaymentRequest());
    const row = transfer(deposit.paymentCode, { reference_number: null });

    expect((await send(row, null)).status).toBeGreaterThanOrEqual(500);
    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);

    respond = () => history([row]);

    expect((await send(row, null)).status).toBe(200);
    await waitForKafka(() => kafka.messages.length >= 1);
    await expect(payment.get(deposit.paymentId)).resolves.toMatchObject({
      status: 'SUCCEEDED',
    });
    expect(kafka.messages).toHaveLength(1);
  }, 20000);
});
