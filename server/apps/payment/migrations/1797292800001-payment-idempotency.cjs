class PaymentIdempotency1797292800001 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE payment_idempotency (
        key text PRIMARY KEY,
        fingerprint text NOT NULL,
        payment_id uuid NOT NULL REFERENCES payments (id)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX payments_collection_idx ON payments (collection_id)',
    );
    await queryRunner.query(
      "CREATE UNIQUE INDEX payments_pending_collection_idx ON payments (collection_id) WHERE status = 'PENDING'",
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DROP INDEX payments_pending_collection_idx');
    await queryRunner.query('DROP INDEX payments_collection_idx');
    await queryRunner.query('DROP TABLE payment_idempotency');
  }
}

module.exports = { PaymentIdempotency1797292800001 };
