import crypto, { randomUUID } from 'node:crypto';

import {
  createPaymentRequest,
  describePayment,
  PaymentFixture,
} from '@payment/test/payment-fixture';

describePayment('Payment bank transfer', () => {
  const payment = new PaymentFixture({
    PAYMENT_MODE: 'test',
    PAYMENT_TEST_BANK_CODE: 'Vietcombank',
    PAYMENT_TEST_ACCOUNT_NUMBER: '0012345678',
    PAYMENT_TEST_ACCOUNT_NAME: 'TAI KHOAN THU',
    PAYMENT_TEST_WEBHOOK_SECRET: randomUUID(),
    PAYMENT_TEST_API_TOKEN: randomUUID(),
    PAYMENT_PRODUCTION_BANK_CODE: 'ACB',
    PAYMENT_PRODUCTION_ACCOUNT_NUMBER: '9988776655',
    PAYMENT_PRODUCTION_ACCOUNT_NAME: 'TAI KHOAN KHAC',
    PAYMENT_CODE_PREFIX: 'TT',
  });

  beforeAll(() => payment.start(), 20_000);
  afterAll(() => payment.close(), 20_000);

  it.each([
    ['PAYMENT_CODE_PREFIX', { PAYMENT_CODE_PREFIX: 'ABC' }],
    ['PAYMENT_MODE', { PAYMENT_MODE: 'prod' }],
    [
      'PAYMENT_TEST_BANK_CODE',
      {
        PAYMENT_MODE: 'test',
        PAYMENT_PRODUCTION_BANK_CODE: 'ACB',
        PAYMENT_PRODUCTION_ACCOUNT_NUMBER: '9988776655',
        PAYMENT_PRODUCTION_ACCOUNT_NAME: 'TAI KHOAN KHAC',
        PAYMENT_PRODUCTION_WEBHOOK_SECRET: randomUUID(),
        PAYMENT_PRODUCTION_API_TOKEN: randomUUID(),
      },
    ],
  ] as const)(
    'refuses to start if %s is invalid or missing',
    async (field, env) => {
      const invalid = new PaymentFixture(env);

      try {
        await expect(invalid.start()).rejects.toThrow(field);
      } finally {
        await invalid.close();
      }
    },
  );

  it('returns test account details and a matching QR for the configured payment code', async () => {
    const deposit = await payment.create(createPaymentRequest());

    expect(deposit.paymentCode).toMatch(/^TT[A-HJ-NP-Z2-9]{5}$/);
    expect(deposit.bankTransfer).toEqual({
      bankCode: 'Vietcombank',
      accountNumber: '0012345678',
      accountName: 'TAI KHOAN THU',
      transferContent: deposit.paymentCode,
      qrCodeUrl: `https://vietqr.app/img?acc=0012345678&bank=Vietcombank&amount=3000000&des=${deposit.paymentCode}`,
    });

    await expect(payment.get(deposit.paymentId)).resolves.toEqual(deposit);
  });

  it('includes SEVQR in both transfer details and the VietinBank QR', async () => {
    const vietinBank = new PaymentFixture({
      PAYMENT_MODE: 'test',
      PAYMENT_TEST_BANK_CODE: 'VietinBank',
      PAYMENT_TEST_ACCOUNT_NUMBER: '0012345678',
      PAYMENT_TEST_ACCOUNT_NAME: 'TAI KHOAN THU',
      PAYMENT_TEST_WEBHOOK_SECRET: randomUUID(),
      PAYMENT_TEST_API_TOKEN: randomUUID(),
    });

    try {
      await vietinBank.start();
      const result = await vietinBank.create(createPaymentRequest());
      const transfer = result.bankTransfer;
      const content = `SEVQR ${result.paymentCode}`;

      expect(result.paymentCode).toMatch(/^DH[A-HJ-NP-Z2-9]{5}$/);
      expect(transfer?.transferContent).toBe(content);
      expect(new URL(transfer?.qrCodeUrl ?? '').searchParams.get('des')).toBe(
        content,
      );
      await expect(vietinBank.get(result.paymentId)).resolves.toEqual(result);
    } finally {
      await vietinBank.close();
    }
  });

  it('assigns distinct codes when concurrent payments draw the same code', async () => {
    const random = jest.spyOn(crypto, 'randomInt');

    try {
      for (const index of [
        29, 9, 25, 11, 31, 29, 9, 25, 11, 31, 2, 3, 4, 5, 6,
      ]) {
        random.mockImplementationOnce(() => index);
      }

      const payments = await Promise.all([
        payment.create(createPaymentRequest()),
        payment.create(createPaymentRequest({ amount: 7_000_000 })),
      ]);

      expect(payments.map(({ paymentCode }) => paymentCode).sort()).toEqual([
        'TT7K3M9',
        'TTCDEFG',
      ]);

      for (const result of payments) {
        expect(result.bankTransfer?.transferContent).toBe(result.paymentCode);
        expect(result.bankTransfer?.qrCodeUrl).toContain(
          `des=${result.paymentCode}`,
        );
        await expect(payment.get(result.paymentId)).resolves.toEqual(result);
      }
    } finally {
      random.mockRestore();
    }
  });
});
