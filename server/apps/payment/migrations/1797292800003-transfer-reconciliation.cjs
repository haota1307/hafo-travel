class TransferReconciliation1797292800003 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE incoming_transfers
        ADD COLUMN candidate_payment_id uuid REFERENCES payments (id),
        ADD COLUMN reconciliation_reason text
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE incoming_transfers
        DROP COLUMN reconciliation_reason,
        DROP COLUMN candidate_payment_id
    `);
  }
}

module.exports = { TransferReconciliation1797292800003 };
