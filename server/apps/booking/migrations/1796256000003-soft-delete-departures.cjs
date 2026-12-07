class SoftDeleteDepartures1796256000003 {
  async up(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE departures ADD COLUMN deleted_at timestamptz, ADD COLUMN deleted_by varchar(128)',
    );
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE departures DROP COLUMN deleted_at, DROP COLUMN deleted_by',
    );
  }
}

module.exports = { SoftDeleteDepartures1796256000003 };
