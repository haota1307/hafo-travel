class DepartureNotifications1796256000050 {
  name = 'DepartureNotifications1796256000050';

  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE departure_notification_requests (
        departure_id uuid NOT NULL REFERENCES departures(id),
        actor_user_id text NOT NULL,
        request_id uuid NOT NULL,
        fingerprint text NOT NULL,
        queued integer NOT NULL,
        PRIMARY KEY (departure_id, actor_user_id, request_id)
      );

      CREATE TABLE departure_notifications (
        id uuid PRIMARY KEY,
        departure_id uuid NOT NULL REFERENCES departures(id),
        departure_code text NOT NULL,
        booking_id uuid NOT NULL REFERENCES bookings(id),
        booking_code text NOT NULL,
        kind text NOT NULL CHECK (kind IN ('manual_reminder', 'automatic_reminder', 'meeting_change', 'missing_passengers')),
        meeting_revision integer NOT NULL,
        fingerprint text NOT NULL,
        note text NOT NULL,
        recipient text NOT NULL,
        subject text NOT NULL,
        body text NOT NULL,
        actor_user_id text,
        process_id text NOT NULL,
        status text NOT NULL CHECK (status IN ('pending', 'sent', 'failed', 'cancelled')),
        requested_at timestamptz NOT NULL,
        completed_at timestamptz,
        available_at timestamptz NOT NULL DEFAULT now(),
        attempts integer NOT NULL DEFAULT 0,
        lease_token uuid,
        lease_expires_at timestamptz,
        delivery_expires_at timestamptz
      );

      CREATE INDEX departure_notifications_history
        ON departure_notifications (departure_id, requested_at DESC, id DESC);
      CREATE INDEX departure_notifications_pending
        ON departure_notifications (available_at, id) WHERE status = 'pending';
      CREATE INDEX departure_notifications_duplicate
        ON departure_notifications (departure_id, booking_id, kind, fingerprint)
        WHERE status IN ('pending', 'sent');
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP TABLE departure_notifications, departure_notification_requests;
    `);
  }
}

module.exports = { DepartureNotifications1796256000050 };
