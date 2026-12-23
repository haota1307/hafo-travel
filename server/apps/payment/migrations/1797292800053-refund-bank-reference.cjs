class RefundBankReference1797292800053 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE payment_refunds ADD COLUMN bank_reference text;
      CREATE UNIQUE INDEX payment_refunds_active_bank_reference
      ON payment_refunds (booking_id, bank_reference)
      WHERE voided_at IS NULL AND bank_reference IS NOT NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE payment_refunds DROP COLUMN bank_reference',
    );
  }
}

module.exports = { RefundBankReference1797292800053 };
