import { Injectable, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type {
  PaymentAdjustment,
  PaymentAdjustmentResult,
} from '@common/interfaces/kafka/payment-adjustment.dto';
import { TransactionService } from '@payment/transaction/services/transaction.service';

@Injectable()
export class PaymentAdjustmentService {
  constructor(
    private readonly database: DataSource,
    private readonly payments: TransactionService,
  ) {}

  apply(command: PaymentAdjustment) {
    const { bookingId, commandId, sequence, request } = command;

    if (request.referenceId !== bookingId) {
      throw new ConflictException('INVALID_ADJUSTMENT');
    }

    return this.database.transaction(async (manager) => {
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 7))',
        [bookingId],
      );
      await manager.query(
        'INSERT INTO payment_adjustments (booking_id,sequence,command_id,command) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
        [bookingId, sequence, commandId, command],
      );
      const [stored] = await manager.query<
        { result: PaymentAdjustmentResult | null }[]
      >(
        'SELECT result FROM payment_adjustments WHERE booking_id=$1 AND sequence=$2 AND command_id=$3 AND command=$4::jsonb',
        [bookingId, sequence, commandId, command],
      );

      if (!stored) {
        throw new ConflictException('ADJUSTMENT_CONFLICT');
      }
      if (stored.result) {
        return [stored.result];
      }

      const [last] = await manager.query<{ sequence: number }[]>(
        'SELECT sequence FROM payment_adjustments WHERE booking_id=$1 AND result IS NOT NULL ORDER BY sequence DESC LIMIT 1',
        [bookingId],
      );
      const pending = await manager.query<{ command: PaymentAdjustment }[]>(
        'SELECT command FROM payment_adjustments WHERE booking_id=$1 AND sequence>$2 ORDER BY sequence',
        [bookingId, last?.sequence ?? 0],
      );
      let next = (last?.sequence ?? 0) + 1;
      const results: PaymentAdjustmentResult[] = [];

      for (const { command: entry } of pending) {
        if (entry.sequence !== next) {
          break;
        }

        const { request: change, ...result } = entry;
        await this.payments.revise(change, entry.processId, manager);
        await manager.query(
          'UPDATE payment_adjustments SET result=$2 WHERE command_id=$1',
          [entry.commandId, result],
        );
        results.push(result);
        next++;
      }

      return results;
    });
  }
}
