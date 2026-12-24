class CancellationRefunds1796256000056 {
  name = 'CancellationRefunds1796256000056';

  async up(queryRunner) {
    await queryRunner.query(`ALTER TABLE departure_cancellation_bookings
      ADD COLUMN refund_target_vnd bigint,
      ADD COLUMN refund_confirmed_at timestamptz;
      UPDATE departure_cancellation_bookings c
      SET refund_confirmed_at=coalesce((jsonb_path_query_first(c.history, '$[*] ? (@.choice == "departure_changed").at') #>> '{}')::timestamptz,
        (b.data->>'cancelledAt')::timestamptz, c.occurred_at),
      refund_target_vnd=(SELECT coalesce(sum(col.amount),0) FROM booking_collections col
        JOIN booking_receipts rec ON rec.collection_id=col.id
        WHERE col.booking_id=b.id AND NOT rec.voided)
        - CASE WHEN b.status='cancelled' THEN 0 ELSE (b.data->>'totalVnd')::bigint END
      FROM bookings b WHERE c.booking_id=b.id AND c.progress='awaiting_refund'`);
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE departure_cancellation_bookings DROP COLUMN refund_target_vnd, DROP COLUMN refund_confirmed_at',
    );
  }
}

module.exports = { CancellationRefunds1796256000056 };
