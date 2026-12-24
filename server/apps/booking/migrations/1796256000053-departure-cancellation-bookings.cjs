class DepartureCancellationBookings1796256000053 {
  name = 'DepartureCancellationBookings1796256000053';

  async up(queryRunner) {
    await queryRunner.query(`ALTER TABLE booking_customer_requests ADD COLUMN preserved boolean NOT NULL DEFAULT false;
    CREATE TABLE departure_cancellation_bookings (
      departure_id uuid NOT NULL REFERENCES departures(id),
      booking_id uuid NOT NULL REFERENCES bookings(id),
      occurred_at timestamptz NOT NULL,
      retained_vnd bigint NOT NULL,
      request_id uuid REFERENCES booking_customer_requests(id),
      outcome text NOT NULL CHECK (outcome IN ('hold_cancelled','cancellation_approved','change_requested','awaiting_choice')),
      PRIMARY KEY (departure_id, booking_id)
    );
    CREATE INDEX departure_cancellation_bookings_booking ON departure_cancellation_bookings(booking_id);`);
  }

  async down(queryRunner) {
    await queryRunner.query(
      'DROP TABLE departure_cancellation_bookings; ALTER TABLE booking_customer_requests DROP COLUMN preserved',
    );
  }
}

module.exports = { DepartureCancellationBookings1796256000053 };
