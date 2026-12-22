class BookingPaymentReminders1796256000043 {
  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE booking_email_outbox
        ADD COLUMN reminder_at timestamptz,
        ADD COLUMN reminder_departure_id uuid,
        ADD CONSTRAINT booking_email_reminder_fields
          CHECK ((reminder_at IS NULL) = (reminder_departure_id IS NULL));
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DELETE FROM booking_email_outbox WHERE reminder_at IS NOT NULL AND outcome IS NULL;
      ALTER TABLE booking_email_outbox
        DROP CONSTRAINT booking_email_reminder_fields,
        DROP COLUMN reminder_at,
        DROP COLUMN reminder_departure_id;
    `);
  }
}

module.exports = { BookingPaymentReminders1796256000043 };
