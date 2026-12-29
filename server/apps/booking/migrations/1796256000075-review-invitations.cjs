class ReviewInvitations1796256000075 {
  name = 'ReviewInvitations1796256000075';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE departure_notifications
        ADD COLUMN review_invited boolean NOT NULL DEFAULT false
        CHECK (NOT review_invited OR kind = 'thank_you');
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE departure_notifications DROP COLUMN review_invited',
    );
  }
}

module.exports = { ReviewInvitations1796256000075 };
