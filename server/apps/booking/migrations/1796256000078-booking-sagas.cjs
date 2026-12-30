class BookingSagas1796256000078 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS saga_runs (
        id text PRIMARY KEY,
        state jsonb NOT NULL,
        due_at bigint GENERATED ALWAYS AS ((state->>'dueAt')::bigint) STORED
      )
    `);
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS saga_runs_due ON saga_runs (due_at) WHERE due_at IS NOT NULL',
    );
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS saga_runs_parent
      ON saga_runs ((state->>'parentId')) WHERE state->>'parentId' IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS saga_runs_expiry
      ON saga_runs (((state->>'expiresAt')::bigint))
      WHERE state->>'expiresAt' IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS saga_runs_start_scope
      ON saga_runs ((state->>'startScope')) WHERE state->>'startScope' IS NOT NULL
    `);
    await queryRunner.query(
      'ALTER TABLE bookings ADD COLUMN checkout_run_id text, ADD COLUMN checkout_payment_choice text, ADD COLUMN departure_change_run_id text',
    );
    await queryRunner.query(
      'ALTER TABLE booking_receipt_messages ADD COLUMN rejected_transfer jsonb',
    );
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE booking_receipt_messages DROP COLUMN rejected_transfer',
    );
    await queryRunner.query(
      'ALTER TABLE bookings DROP COLUMN checkout_run_id, DROP COLUMN checkout_payment_choice, DROP COLUMN departure_change_run_id',
    );
    await queryRunner.query('DROP TABLE saga_runs');
  }
}

module.exports = { BookingSagas1796256000078 };
