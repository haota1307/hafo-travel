class CreateBookings1796256000007 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE bookings (
        id uuid PRIMARY KEY,
        code_number integer GENERATED ALWAYS AS IDENTITY UNIQUE,
        departure_id uuid NOT NULL REFERENCES departures(id),
        adult_count integer NOT NULL CHECK (adult_count > 0),
        child_count integer NOT NULL DEFAULT 0 CHECK (child_count >= 0),
        infant_count integer NOT NULL DEFAULT 0 CHECK (infant_count >= 0),
        status varchar(12) NOT NULL CHECK (status IN ('pending', 'confirmed', 'cancelled')),
        hold_expires_at timestamptz NOT NULL,
        data jsonb NOT NULL,
        created_at timestamptz NOT NULL,
        created_by varchar(128) NOT NULL
      );
      CREATE INDEX bookings_departure_seats ON bookings (departure_id, status, hold_expires_at);
      CREATE INDEX bookings_created_at ON bookings (created_at DESC, code_number DESC);
      CREATE TABLE booking_history (
        id uuid PRIMARY KEY,
        booking_id uuid NOT NULL REFERENCES bookings(id),
        action varchar(40) NOT NULL,
        actor_user_id varchar(128) NOT NULL,
        created_at timestamptz NOT NULL,
        before_data jsonb,
        after_data jsonb NOT NULL
      );
      CREATE INDEX booking_history_booking ON booking_history (booking_id, created_at);
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE booking_history; DROP TABLE bookings');
  }
}

module.exports = { CreateBookings1796256000007 };
