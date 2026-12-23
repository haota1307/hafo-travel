class Refunds1797292800036 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE SEQUENCE payment_refund_code_seq;
      CREATE TABLE payment_refunds (
        id uuid PRIMARY KEY,
        booking_id uuid NOT NULL,
        booking_code text NOT NULL,
        code text NOT NULL UNIQUE DEFAULT ('RF-' || nextval('payment_refund_code_seq')::text),
        amount bigint NOT NULL CHECK (amount > 0),
        method text NOT NULL CHECK (method IN ('cash', 'transfer')),
        occurred_at timestamptz NOT NULL,
        reason text NOT NULL,
        reason_detail text,
        note text,
        created_by text NOT NULL,
        created_at timestamptz NOT NULL,
        voided_at timestamptz,
        idempotency_key text NOT NULL,
        fingerprint text NOT NULL,
        UNIQUE (created_by, idempotency_key)
      );
      CREATE INDEX payment_refunds_booking_history ON payment_refunds (booking_id, created_at DESC);
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(
      'DROP TABLE payment_refunds; DROP SEQUENCE payment_refund_code_seq',
    );
  }
}

module.exports = { Refunds1797292800036 };
