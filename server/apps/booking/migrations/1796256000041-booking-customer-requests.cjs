class BookingCustomerRequests1796256000041 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE booking_customer_requests (
        id uuid PRIMARY KEY,
        sequence bigint GENERATED ALWAYS AS IDENTITY,
        booking_id uuid NOT NULL REFERENCES bookings(id),
        type text NOT NULL CHECK (type IN ('cancellation', 'departure_change')),
        status text NOT NULL CHECK (status IN ('pending', 'withdrawn', 'approved', 'rejected', 'expired')),
        reason text NOT NULL,
        created_at timestamptz NOT NULL,
        expires_on date NOT NULL,
        resolved_at timestamptz,
        resolution_reason text
      );
      CREATE UNIQUE INDEX booking_customer_requests_pending
        ON booking_customer_requests (booking_id) WHERE status = 'pending';
      CREATE INDEX booking_customer_requests_latest
        ON booking_customer_requests (booking_id, sequence DESC);
      CREATE INDEX booking_customer_requests_due
        ON booking_customer_requests (expires_on, booking_id) WHERE status = 'pending';
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE booking_customer_requests');
  }
}

module.exports = { BookingCustomerRequests1796256000041 };
