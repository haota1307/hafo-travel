class IncomingTransfers1797292800002 {
  async up(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE payments ADD COLUMN status_version integer NOT NULL DEFAULT 1',
    );
    await queryRunner.query(
      "CREATE UNIQUE INDEX payments_succeeded_collection_idx ON payments (collection_id) WHERE status = 'SUCCEEDED'",
    );
    await queryRunner.query(`
      CREATE TABLE incoming_transfers (
        id uuid PRIMARY KEY,
        provider text NOT NULL,
        source text NOT NULL,
        provider_transaction_id text NOT NULL,
        reference_code text,
        bank_code text NOT NULL,
        account_number text NOT NULL,
        amount bigint NOT NULL CHECK (amount > 0 AND amount <= 9007199254740991),
        content text NOT NULL,
        code text,
        occurred_at timestamptz NOT NULL,
        payment_id uuid REFERENCES payments (id),
        UNIQUE (provider, source, provider_transaction_id)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE payment_outbox (
        id uuid PRIMARY KEY,
        topic text NOT NULL,
        key text NOT NULL,
        payload jsonb NOT NULL,
        process_id text NOT NULL,
        attempts integer NOT NULL DEFAULT 0,
        available_at timestamptz NOT NULL DEFAULT now(),
        lease_token uuid
      )
    `);
    await queryRunner.query(
      'CREATE INDEX payment_outbox_due_idx ON payment_outbox (available_at, id)',
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE payment_outbox');
    await queryRunner.query('DROP TABLE incoming_transfers');
    await queryRunner.query('DROP INDEX payments_succeeded_collection_idx');
    await queryRunner.query('ALTER TABLE payments DROP COLUMN status_version');
  }
}

module.exports = { IncomingTransfers1797292800002 };
