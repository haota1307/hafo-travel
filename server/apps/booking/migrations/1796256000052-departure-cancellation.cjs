class DepartureCancellation1796256000052 {
  name = 'DepartureCancellation1796256000052';

  async up(queryRunner) {
    await queryRunner.query(`ALTER TABLE departures DROP CONSTRAINT departures_operation_status_check,
    ADD CONSTRAINT departures_operation_status_check CHECK(operation_status IN ('preparing','gathering','departed','cancelled')),
    ADD CONSTRAINT cancelled_departure_closed CHECK(operation_status <> 'cancelled' OR status = 'closed')`);
  }

  async down(queryRunner) {
    await queryRunner.query(`ALTER TABLE departures DROP CONSTRAINT cancelled_departure_closed, DROP CONSTRAINT departures_operation_status_check,
    ADD CONSTRAINT departures_operation_status_check CHECK(operation_status IN ('preparing','gathering','departed'))`);
  }
}

module.exports = { DepartureCancellation1796256000052 };
