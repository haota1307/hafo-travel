class SoftDeleteTours1796256000002 {
  async up(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE tours ADD COLUMN deleted_at timestamptz, ADD COLUMN deleted_by varchar(128)',
    );
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE tours DROP COLUMN deleted_at, DROP COLUMN deleted_by',
    );
  }
}

module.exports = { SoftDeleteTours1796256000002 };
