class RemoveRefundAttachments1797292800058 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE payment_refund_attachments ALTER COLUMN position DROP NOT NULL
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE payment_refund_attachments ALTER COLUMN position SET NOT NULL
    `);
  }
}

module.exports = { RemoveRefundAttachments1797292800058 };
