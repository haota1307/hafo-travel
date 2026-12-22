import type {
  BankTransfer,
  Payment,
} from '@common/interfaces/grpc/payment/v1/payment';

import type { ProviderConfiguration } from '@payment/config/provider.configuration';

type TransferInput = Pick<Payment, 'amount' | 'paymentCode'>;

export abstract class ProviderService {
  abstract transfer(input: TransferInput): BankTransfer;
}

export class BankTransferProvider extends ProviderService {
  constructor(
    private readonly account: ProviderConfiguration,
    private readonly qrUrl: string,
  ) {
    super();
  }

  transfer({ amount, paymentCode }: TransferInput): BankTransfer {
    const { bankCode, accountNumber, accountName } = this.account;
    const transferContent =
      bankCode.toUpperCase() === 'VIETINBANK'
        ? `SEVQR ${paymentCode}`
        : paymentCode;
    const query = new URLSearchParams({
      acc: accountNumber,
      bank: bankCode,
      amount: String(amount),
      des: transferContent,
    });

    return {
      bankCode,
      accountNumber,
      accountName,
      transferContent,
      qrCodeUrl: `${this.qrUrl}?${query}`,
    };
  }
}
