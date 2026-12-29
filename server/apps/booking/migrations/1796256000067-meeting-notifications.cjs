class MeetingNotifications1796256000067 {
  name = 'MeetingNotifications1796256000067';

  async up(runner) {
    await runner.query(
      `CREATE TABLE booking_meeting_reminders (booking_id uuid REFERENCES bookings(id),departure_id uuid REFERENCES departures(id),PRIMARY KEY (booking_id,departure_id))`,
    );
  }

  async down(runner) {
    await runner.query(`DROP TABLE booking_meeting_reminders`);
  }
}

module.exports = { MeetingNotifications1796256000067 };
