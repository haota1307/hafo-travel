class BookingPassengerIds1796256000047 {
  async up(queryRunner) {
    await queryRunner.query(`
      UPDATE bookings
      SET data = jsonb_set(data, '{passengers}', (
        SELECT jsonb_agg(
          CASE WHEN NULLIF(passenger->>'id', '') IS NULL
            THEN passenger || jsonb_build_object('id', gen_random_uuid())
            ELSE passenger END
          ORDER BY position
        )
        FROM jsonb_array_elements(data->'passengers')
          WITH ORDINALITY AS passengers(passenger, position)
      ))
      WHERE EXISTS (
        SELECT 1
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(data->'passengers') = 'array'
            THEN data->'passengers' ELSE '[]'::jsonb END
        ) AS passengers(passenger)
        WHERE NULLIF(passenger->>'id', '') IS NULL
      );
    `);
  }

  down() {
    return Promise.resolve();
  }
}

module.exports = { BookingPassengerIds1796256000047 };
