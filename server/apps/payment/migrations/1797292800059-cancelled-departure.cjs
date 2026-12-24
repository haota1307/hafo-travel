class CancelledDeparture1797292800059 {
  name = 'CancelledDeparture1797292800059';

  async up(runner) {
    await runner.query(
      'ALTER TABLE payments ADD COLUMN cancelled_departure_id uuid',
    );
  }

  async down(runner) {
    await runner.query(
      'ALTER TABLE payments DROP COLUMN cancelled_departure_id',
    );
  }
}

module.exports = { CancelledDeparture1797292800059 };
