class ClosedBookings1797292800061 {
  async up(runner) {
    await runner.query(`
      CREATE TABLE booking_departure_changes (
        reference_id text NOT NULL,
        change_id text NOT NULL,
        PRIMARY KEY(reference_id, change_id)
      )
    `);
    await runner.query(
      'CREATE TABLE closed_bookings (reference_id text PRIMARY KEY)',
    );
    await runner.query(`
      CREATE TABLE closed_booking_collections (
        reference_id text NOT NULL,
        collection_id text NOT NULL,
        departure_id text NOT NULL,
        PRIMARY KEY(reference_id, collection_id)
      )
    `);
  }

  async down(runner) {
    await runner.query('DROP TABLE booking_departure_changes');
    await runner.query('DROP TABLE closed_booking_collections');
    await runner.query('DROP TABLE closed_bookings');
  }
}

module.exports = { ClosedBookings1797292800061 };
