class NotificationPreferences1798416000008 {
  name = 'NotificationPreferences1798416000008';

  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE notification_preferences (
        user_id text PRIMARY KEY,
        toast boolean NOT NULL DEFAULT true,
        sound boolean NOT NULL DEFAULT false,
        new_inquiries boolean NOT NULL DEFAULT true,
        new_bookings boolean NOT NULL DEFAULT true,
        reminders boolean NOT NULL DEFAULT true
      )
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE notification_preferences');
  }
}

module.exports = { NotificationPreferences1798416000008 };
