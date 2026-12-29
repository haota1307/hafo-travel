class CreateTourReviews1796256000071 {
  name = 'CreateTourReviews1796256000071';

  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE tour_reviews (
        id uuid PRIMARY KEY,
        booking_id uuid NOT NULL REFERENCES bookings(id),
        departure_id uuid NOT NULL REFERENCES departures(id),
        tour_id uuid NOT NULL REFERENCES tours(id),
        customer_user_id varchar(128) NOT NULL,
        rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment varchar(2000) NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL,
        UNIQUE (departure_id, customer_user_id)
      );

      CREATE INDEX tour_reviews_tour_idx ON tour_reviews (tour_id, created_at DESC, id);

      CREATE VIEW review_eligible_bookings AS
      SELECT b.id AS booking_id, b.departure_id, d.tour_id, b.data->>'customerUserId' AS customer_user_id
      FROM bookings b JOIN departures d ON d.id = b.departure_id
      WHERE b.status = 'confirmed' AND d.operation_status = 'completed'
        AND b.data->>'customerUserId' IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM departure_attendance a
          WHERE a.departure_id = d.id AND a.booking_id = b.id
            AND a.invalidated_at IS NULL AND a.status = 'present'
        );

      CREATE VIEW public_tour_reviews AS
      SELECT r.* FROM tour_reviews r
        JOIN review_eligible_bookings USING (booking_id, departure_id, tour_id, customer_user_id);
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP VIEW public_tour_reviews;
      DROP VIEW review_eligible_bookings;
      DROP TABLE tour_reviews;
    `);
  }
}

module.exports = { CreateTourReviews1796256000071 };
