class CompletionNotices1796256000062 {
  name = 'CompletionNotices1796256000062';

  async up(queryRunner) {
    await queryRunner.query(`ALTER TABLE departure_notifications DROP CONSTRAINT departure_notifications_kind_check,
    ADD CHECK(kind IN ('manual_reminder','automatic_reminder','meeting_change','missing_passengers','departure_cancelled','thank_you'));
    CREATE UNIQUE INDEX departure_completion_notice ON departure_notifications(departure_id,booking_id) WHERE kind='thank_you'`);
  }

  async down(queryRunner) {
    await queryRunner.query(`DROP INDEX departure_completion_notice;
    DELETE FROM departure_notifications WHERE kind='thank_you';
    ALTER TABLE departure_notifications DROP CONSTRAINT departure_notifications_kind_check,
    ADD CHECK(kind IN ('manual_reminder','automatic_reminder','meeting_change','missing_passengers','departure_cancelled'))`);
  }
}

module.exports = { CompletionNotices1796256000062 };
