class TourReviewModeration1796256000077 {
  name = 'TourReviewModeration1796256000077';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE tour_reviews
        ADD COLUMN moderation_status text CHECK (moderation_status IN ('hidden', 'pending_review')),
        ADD COLUMN moderation_history jsonb NOT NULL DEFAULT '[]';

      CREATE OR REPLACE VIEW public_tour_reviews AS
      SELECT r.id, r.booking_id, r.departure_id, r.tour_id, r.customer_user_id,
        r.rating, r.comment, r.created_at, r.images, r.reply
      FROM tour_reviews r
        JOIN review_eligible_bookings USING (booking_id, departure_id, tour_id, customer_user_id)
      WHERE r.deleted_at IS NULL AND r.moderation_status IS NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      CREATE OR REPLACE VIEW public_tour_reviews AS
      SELECT r.id, r.booking_id, r.departure_id, r.tour_id, r.customer_user_id,
        r.rating, r.comment, r.created_at, r.images, r.reply
      FROM tour_reviews r
        JOIN review_eligible_bookings USING (booking_id, departure_id, tour_id, customer_user_id)
      WHERE r.deleted_at IS NULL;

      ALTER TABLE tour_reviews DROP COLUMN moderation_status, DROP COLUMN moderation_history;
    `);
  }
}

module.exports = { TourReviewModeration1796256000077 };
