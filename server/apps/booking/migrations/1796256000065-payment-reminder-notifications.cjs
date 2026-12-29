class PaymentReminderNotifications1796256000065 {
  name = 'PaymentReminderNotifications1796256000065';

  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE booking_payment_notifications (
        booking_id uuid NOT NULL REFERENCES bookings(id),
        kind text NOT NULL,
        due_at timestamptz NOT NULL,
        departure_id uuid NOT NULL,
        PRIMARY KEY(booking_id,kind,due_at,departure_id)
      )
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE booking_payment_notifications');
  }
}

module.exports = { PaymentReminderNotifications1796256000065 };
