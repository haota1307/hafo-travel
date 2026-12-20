class PaymentMethod1797292800028 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE payments ADD COLUMN method text NOT NULL DEFAULT 'transfer'
        CHECK (method IN ('transfer', 'cash'));
      CREATE INDEX incoming_transfers_payment_idx ON incoming_transfers(payment_id, occurred_at)
        WHERE payment_id IS NOT NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP INDEX incoming_transfers_payment_idx;
      ALTER TABLE payments DROP COLUMN method;
    `);
  }
}

module.exports = { PaymentMethod1797292800028 };
