class PaymentHistory1797292800024 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE payment_history (
        payment_id uuid NOT NULL REFERENCES payments (id),
        action text NOT NULL,
        performed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        actor_user_id text,
        reason text,
        PRIMARY KEY (payment_id, action)
      );
      CREATE INDEX transfers_by_request ON incoming_transfers (payment_id) WHERE payment_id IS NOT NULL;
      CREATE INDEX transfers_by_candidate ON incoming_transfers (candidate_payment_id) WHERE candidate_payment_id IS NOT NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP INDEX transfers_by_candidate;
      DROP INDEX transfers_by_request;
      DROP TABLE payment_history;
    `);
  }
}

module.exports = { PaymentHistory1797292800024 };
