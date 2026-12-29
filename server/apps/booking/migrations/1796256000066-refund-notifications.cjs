class RefundNotifications1796256000066 {
  name = 'RefundNotifications1796256000066';

  async up(runner) {
    await runner.query(`
      CREATE TABLE booking_refund_work (
        booking_id uuid PRIMARY KEY REFERENCES bookings(id)
      );
      ALTER TABLE booking_refunds
        ADD COLUMN notified_user_id text,
        ADD COLUMN correction_notified boolean NOT NULL DEFAULT false;
    `);
  }

  async down(runner) {
    await runner.query(`
      ALTER TABLE booking_refunds DROP COLUMN correction_notified, DROP COLUMN notified_user_id;
      DROP TABLE booking_refund_work;
    `);
  }
}

module.exports = { RefundNotifications1796256000066 };
