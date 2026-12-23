class DepartureAttendance1796256000051 {
  name = 'DepartureAttendance1796256000051';

  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE departure_attendance (
        id uuid PRIMARY KEY,
        departure_id uuid NOT NULL REFERENCES departures(id),
        booking_id uuid NOT NULL REFERENCES bookings(id),
        row_key varchar(64) NOT NULL,
        status varchar(8) NOT NULL CHECK (status IN ('present', 'absent')),
        actor_user_id varchar(128) NOT NULL,
        occurred_at timestamptz NOT NULL,
        invalidated_at timestamptz
      );

      CREATE UNIQUE INDEX departure_attendance_active_idx
        ON departure_attendance (departure_id, booking_id, row_key)
        WHERE invalidated_at IS NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE departure_attendance');
  }
}

module.exports = { DepartureAttendance1796256000051 };
