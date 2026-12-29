class DeleteTourReviews1796256000073 {
  name = 'DeleteTourReviews1796256000073';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE tour_reviews
        ADD COLUMN deleted_at timestamptz,
        ALTER COLUMN rating DROP NOT NULL,
        ADD CONSTRAINT tour_reviews_content_check CHECK (
          (deleted_at IS NULL AND rating IS NOT NULL)
          OR (deleted_at IS NOT NULL AND rating IS NULL AND comment = '')
        );

      CREATE OR REPLACE VIEW public_tour_reviews AS
      SELECT r.id, r.booking_id, r.departure_id, r.tour_id, r.customer_user_id,
        r.rating, r.comment, r.created_at
      FROM tour_reviews r
        JOIN review_eligible_bookings USING (booking_id, departure_id, tour_id, customer_user_id)
      WHERE r.deleted_at IS NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP VIEW public_tour_reviews;
      DELETE FROM tour_reviews WHERE deleted_at IS NOT NULL;
      ALTER TABLE tour_reviews
        DROP CONSTRAINT tour_reviews_content_check,
        DROP COLUMN deleted_at,
        ALTER COLUMN rating SET NOT NULL;

      CREATE VIEW public_tour_reviews AS
      SELECT r.* FROM tour_reviews r
        JOIN review_eligible_bookings USING (booking_id, departure_id, tour_id, customer_user_id);
    `);
  }
}

module.exports = { DeleteTourReviews1796256000073 };
