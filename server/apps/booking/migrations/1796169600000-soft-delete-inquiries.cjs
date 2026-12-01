class SoftDeleteInquiries1796169600000 {
  async up(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE inquiries ADD COLUMN deleted_at timestamptz, ADD COLUMN deleted_by varchar(128)',
    );
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE inquiries DROP COLUMN deleted_at, DROP COLUMN deleted_by',
    );
  }
}

module.exports = { SoftDeleteInquiries1796169600000 };
