class ManualReconciliation1797292800011 {
  async up(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE incoming_transfers ADD COLUMN reconciliation jsonb',
    );
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE incoming_transfers DROP COLUMN reconciliation',
    );
  }
}

module.exports = { ManualReconciliation1797292800011 };
