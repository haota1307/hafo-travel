class ReceiptMessages1796256000038 {
  async up(queryRunner) {
    await queryRunner.query(
      'CREATE TABLE booking_receipt_messages (message_id text PRIMARY KEY)',
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE booking_receipt_messages');
  }
}

module.exports = { ReceiptMessages1796256000038 };
