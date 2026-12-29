class TourReviewImages1796256000074 {
  name = 'TourReviewImages1796256000074';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE tour_reviews
        ADD COLUMN images jsonb NOT NULL DEFAULT '[]',
        ADD CONSTRAINT tour_reviews_images_check CHECK (
          jsonb_typeof(images) = 'array' AND jsonb_array_length(images) <= 5
          AND (deleted_at IS NULL OR images = '[]')
        );

      CREATE OR REPLACE VIEW public_tour_reviews AS
      SELECT r.id, r.booking_id, r.departure_id, r.tour_id, r.customer_user_id,
        r.rating, r.comment, r.created_at, r.images
      FROM tour_reviews r
        JOIN review_eligible_bookings USING (booking_id, departure_id, tour_id, customer_user_id)
      WHERE r.deleted_at IS NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP VIEW public_tour_reviews;
      ALTER TABLE tour_reviews DROP COLUMN images;

      CREATE VIEW public_tour_reviews AS
      SELECT r.id, r.booking_id, r.departure_id, r.tour_id, r.customer_user_id,
        r.rating, r.comment, r.created_at
      FROM tour_reviews r
        JOIN review_eligible_bookings USING (booking_id, departure_id, tour_id, customer_user_id)
      WHERE r.deleted_at IS NULL;
    `);
  }
}

module.exports = { TourReviewImages1796256000074 };
