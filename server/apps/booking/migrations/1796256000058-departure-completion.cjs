class DepartureCompletion1796256000058 {
  name = 'DepartureCompletion1796256000058';

  async up(queryRunner) {
    await queryRunner.query(`ALTER TABLE departures DROP CONSTRAINT departures_operation_status_check,
    ADD CONSTRAINT departures_operation_status_check CHECK(operation_status IN ('preparing','gathering','departed','cancelled','completed')),
    ADD CONSTRAINT completed_departure_closed CHECK(operation_status <> 'completed' OR status = 'closed')`);
  }

  async down(queryRunner) {
    await queryRunner.query(`ALTER TABLE departures DROP CONSTRAINT completed_departure_closed, DROP CONSTRAINT departures_operation_status_check,
    ADD CONSTRAINT departures_operation_status_check CHECK(operation_status IN ('preparing','gathering' ,'departed','cancelled'))`);
  }
}

module.exports = { DepartureCompletion1796256000058 };
