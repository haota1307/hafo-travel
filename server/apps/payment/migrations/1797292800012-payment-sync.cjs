class PaymentSync1797292800012 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE transfer_source_ids (
        provider text NOT NULL,
        source text NOT NULL,
        provider_transaction_id text NOT NULL,
        transfer_id uuid NOT NULL REFERENCES incoming_transfers(id),
        PRIMARY KEY (provider,source,provider_transaction_id),
        UNIQUE (transfer_id,source)
      )
    `);
    await queryRunner.query(`
      INSERT INTO transfer_source_ids
      SELECT provider,source,provider_transaction_id,id FROM incoming_transfers WHERE source IN ('history','webhook')
    `);
    await queryRunner.query(
      'CREATE INDEX incoming_transfer_lookup_idx ON incoming_transfers(provider,bank_code,account_number,amount,occurred_at)',
    );
    await queryRunner.query(`
      CREATE TABLE payment_sync_progress (
        account text PRIMARY KEY,
        activated_at timestamptz NOT NULL DEFAULT date_trunc('second',now()),
        since_id uuid
      )
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE payment_sync_progress');
    await queryRunner.query('DROP INDEX incoming_transfer_lookup_idx');
    await queryRunner.query('DROP TABLE transfer_source_ids');
  }
}

module.exports = { PaymentSync1797292800012 };
