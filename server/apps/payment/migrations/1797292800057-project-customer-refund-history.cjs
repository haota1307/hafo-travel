class ProjectCustomerRefundHistory1797292800057 {
  async up(queryRunner) {
    await queryRunner.query(`
      INSERT INTO payment_outbox (id, topic, key, payload, process_id)
      SELECT gen_random_uuid(), 'payment.event.refund-changed.v1', booking_id::text,
        jsonb_build_object(
          'refundId', id, 'bookingId', booking_id, 'amount', amount,
          'voided', false, 'code', code, 'method', method,
          'occurredAt', to_char(occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          'historyOnly', true
        ), 'customer-refund-history-migration'
      FROM payment_refunds WHERE voided_at IS NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DELETE FROM payment_outbox
      WHERE topic = 'payment.event.refund-changed.v1'
        AND process_id = 'customer-refund-history-migration';
    `);
  }
}

module.exports = { ProjectCustomerRefundHistory1797292800057 };
