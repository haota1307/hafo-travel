class VoidReceipts1796256000037 {
  async up(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE booking_receipts ADD COLUMN voided boolean NOT NULL DEFAULT false',
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DELETE FROM booking_receipts WHERE voided');
    await queryRunner.query('ALTER TABLE booking_receipts DROP COLUMN voided');
  }
}

module.exports = { VoidReceipts1796256000037 };
