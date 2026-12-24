class DepartureCancellationNotices1796256000054 {
  name = 'DepartureCancellationNotices1796256000054';

  async up(queryRunner) {
    await queryRunner.query(`ALTER TABLE departure_notifications DROP CONSTRAINT departure_notifications_kind_check,
ADD CHECK(kind IN ('manual_reminder','automatic_reminder','meeting_change','missing_passengers','departure_cancelled'));
CREATE UNIQUE INDEX departure_cancellation_notice ON departure_notifications(departure_id,booking_id) WHERE kind='departure_cancelled'`);
  }

  async down(queryRunner) {
    await queryRunner.query(`DROP INDEX departure_cancellation_notice;
DELETE FROM departure_notifications WHERE kind='departure_cancelled';
ALTER TABLE departure_notifications DROP CONSTRAINT departure_notifications_kind_check,
ADD CHECK(kind IN ('manual_reminder','automatic_reminder','meeting_change','missing_passengers'))`);
  }
}

module.exports = { DepartureCancellationNotices1796256000054 };
