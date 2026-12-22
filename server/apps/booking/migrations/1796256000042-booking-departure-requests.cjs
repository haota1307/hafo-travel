class BookingDepartureRequests1796256000042 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE booking_customer_requests
        ADD COLUMN proposed_departure_id uuid REFERENCES departures(id),
        ADD COLUMN proposed_departure_date date,
        ADD COLUMN proposed_total_vnd bigint,
        ADD COLUMN price_difference_vnd bigint,
        ADD CONSTRAINT booking_departure_request_quote CHECK (
          type <> 'departure_change' OR (
            proposed_departure_id IS NOT NULL AND proposed_departure_date IS NOT NULL
            AND proposed_total_vnd IS NOT NULL AND price_difference_vnd IS NOT NULL
            AND proposed_total_vnd >= 0
          )
        );
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE booking_customer_requests
        DROP CONSTRAINT booking_departure_request_quote,
        DROP COLUMN proposed_departure_id,
        DROP COLUMN proposed_departure_date,
        DROP COLUMN proposed_total_vnd,
        DROP COLUMN price_difference_vnd;
    `);
  }
}

module.exports = { BookingDepartureRequests1796256000042 };
