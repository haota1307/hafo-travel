class VoidRefunds1797292800037 {
  async up(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE payment_refunds ADD COLUMN voided_by text, ADD COLUMN void_reason text',
    );
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE payment_refunds DROP COLUMN voided_by, DROP COLUMN void_reason',
    );
  }
}

module.exports = { VoidRefunds1797292800037 };
