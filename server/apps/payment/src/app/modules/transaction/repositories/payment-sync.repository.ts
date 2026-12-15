import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class PaymentSyncRepository {
  constructor(private readonly database: DataSource) {}

  async activate(account: string) {
    await this.database.query(
      'INSERT INTO payment_sync_progress (account) VALUES ($1) ON CONFLICT DO NOTHING',
      [account],
    );
  }

  async progress(account: string) {
    const [row] = await this.database.query<
      { activated_at: Date; since_id: string | null }[]
    >(
      'SELECT activated_at,since_id FROM payment_sync_progress WHERE account=$1',
      [account],
    );

    return row;
  }

  async advance(account: string, sinceId: string | null, lastId: string) {
    await this.database.query(
      'UPDATE payment_sync_progress SET since_id=$3 WHERE account=$1 AND since_id IS NOT DISTINCT FROM $2',
      [account, sinceId, lastId],
    );
  }
}
