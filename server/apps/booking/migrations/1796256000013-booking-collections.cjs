class BookingCollections1796256000013 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE booking_collections (
        id uuid PRIMARY KEY,
        booking_id uuid NOT NULL REFERENCES bookings(id),
        amount bigint NOT NULL CHECK (amount > 0),
        payment_type text NOT NULL,
        created_by text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        idempotency_key uuid NOT NULL,
        fingerprint text NOT NULL,
        UNIQUE (created_by, idempotency_key)
      );
      CREATE INDEX booking_collections_booking ON booking_collections (booking_id, created_at);
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE booking_collections');
  }
}

module.exports = { BookingCollections1796256000013 };
