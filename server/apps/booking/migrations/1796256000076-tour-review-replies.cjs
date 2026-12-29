class TourReviewReplies1796256000076 {
  name = 'TourReviewReplies1796256000076';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE tour_reviews ADD COLUMN reply text;

      CREATE OR REPLACE VIEW public_tour_reviews AS
      SELECT r.id, r.booking_id, r.departure_id, r.tour_id, r.customer_user_id,
        r.rating, r.comment, r.created_at, r.images, r.reply
      FROM tour_reviews r
        JOIN review_eligible_bookings USING (booking_id, departure_id, tour_id, customer_user_id)
      WHERE r.deleted_at IS NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP VIEW public_tour_reviews;
      ALTER TABLE tour_reviews DROP COLUMN reply;

      CREATE VIEW public_tour_reviews AS
      SELECT r.id, r.booking_id, r.departure_id, r.tour_id, r.customer_user_id,
        r.rating, r.comment, r.created_at, r.images
      FROM tour_reviews r
        JOIN review_eligible_bookings USING (booking_id, departure_id, tour_id, customer_user_id)
      WHERE r.deleted_at IS NULL;
    `);
  }
}

module.exports = { TourReviewReplies1796256000076 };
