class BookingEmailOutbox1796256000040 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE booking_email_outbox (
        id uuid PRIMARY KEY,
        booking_id uuid NOT NULL REFERENCES bookings(id),
        event_key text NOT NULL,
        customer_user_id text NOT NULL,
        locale text NOT NULL,
        subject text NOT NULL,
        body text NOT NULL,
        process_id text NOT NULL,
        available_at timestamptz NOT NULL DEFAULT now(),
        attempts integer NOT NULL DEFAULT 0,
        lease_token uuid,
        lease_expires_at timestamptz,
        delivery_expires_at timestamptz,
        request jsonb,
        outcome text CHECK (outcome IN ('sent', 'skipped', 'failed')),
        UNIQUE (booking_id, event_key)
      );
      CREATE INDEX booking_email_outbox_due ON booking_email_outbox (available_at, id)
        WHERE outcome IS NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE booking_email_outbox');
  }
}

module.exports = { BookingEmailOutbox1796256000040 };
