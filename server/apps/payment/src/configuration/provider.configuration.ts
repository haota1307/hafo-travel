export class ProviderConfiguration {
  readonly mode: 'mock' | 'test' | 'production';
  readonly codePrefix: string;
  readonly bankCode: string;
  readonly accountNumber: string;
  readonly accountName: string;
  readonly webhookSecret: string;
  readonly apiToken: string;
  readonly syncIntervalMs: number;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    const mode = env['PAYMENT_MODE'] || 'mock';

    if (mode !== 'mock' && mode !== 'test' && mode !== 'production') {
      throw new Error('Invalid PAYMENT_MODE');
    }

    this.mode = mode;
    this.syncIntervalMs = Number(env['PAYMENT_SYNC_INTERVAL_MS'] || 300_000);

    if (
      !Number.isInteger(this.syncIntervalMs) ||
      this.syncIntervalMs < 1 ||
      this.syncIntervalMs > 2_147_483_647
    ) {
      throw new Error(
        'PAYMENT_SYNC_INTERVAL_MS must be an integer between 1 and 2147483647',
      );
    }

    this.codePrefix = (env['PAYMENT_CODE_PREFIX'] || 'DH').trim().toUpperCase();

    if (!/^[A-HJ-NP-Z2-9]{2}$/.test(this.codePrefix)) {
      throw new Error('Invalid PAYMENT_CODE_PREFIX');
    }

    if (mode === 'mock') {
      this.bankCode = 'MOCK';
      this.accountNumber = '0000000000';
      this.accountName = 'MOCK ACCOUNT';
      this.webhookSecret = '';
      this.apiToken = '';

      return;
    }

    const required = (field: string, pattern?: RegExp) => {
      const key = `PAYMENT_${mode.toUpperCase()}_${field}`;
      const value = env[key]?.trim();

      if (!value || (pattern && !pattern.test(value))) {
        throw new Error(`Invalid ${key}`);
      }

      return value;
    };

    this.bankCode = required('BANK_CODE', /^[A-Za-z0-9]+$/);
    this.accountNumber = required('ACCOUNT_NUMBER', /^[A-Za-z0-9]+$/);
    this.accountName = required('ACCOUNT_NAME');
    this.webhookSecret = required('WEBHOOK_SECRET');
    this.apiToken = required('API_TOKEN');
  }
}
