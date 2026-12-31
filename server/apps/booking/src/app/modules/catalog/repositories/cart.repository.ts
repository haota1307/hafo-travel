import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import type { PublicDepartureQuote } from '@common/interfaces/grpc/booking/v1/booking';

@Injectable()
export class CartRepository {
  constructor(private readonly source: DataSource) {}

  async list(customerUserId: string) {
    const rows = await this.source.query<{ quote: PublicDepartureQuote }[]>(
      'SELECT quote FROM customer_cart_items WHERE customer_user_id=$1 ORDER BY created_at, departure_id',
      [customerUserId],
    );

    return rows.map((row) => row.quote);
  }

  async save(
    customerUserId: string,
    quote: PublicDepartureQuote,
    merge: boolean,
  ) {
    const conflict = merge
      ? 'DO NOTHING'
      : 'DO UPDATE SET quote=excluded.quote';
    const rows = await this.source.query<{ departure_id: string }[]>(
      `INSERT INTO customer_cart_items(customer_user_id,departure_id,quote)
    VALUES ($1,$2,$3) ON CONFLICT(customer_user_id,departure_id) ${conflict} RETURNING departure_id`,
      [customerUserId, quote.departureId, quote],
    );

    return rows.length > 0;
  }

  async remove(customerUserId: string, departureId: string) {
    const [, affected] = await this.source.query<[unknown[], number]>(
      'DELETE FROM customer_cart_items WHERE customer_user_id=$1 AND departure_id=$2',
      [customerUserId, departureId],
    );

    return affected > 0;
  }
}
