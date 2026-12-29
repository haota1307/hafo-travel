class NotificationOutbox1796256000063 {
  name = 'NotificationOutbox1796256000063';

  async up(queryRunner) {
    await queryRunner.query(`CREATE TABLE notification_outbox (
      id uuid PRIMARY KEY,
      payload jsonb NOT NULL,
      process_id text NOT NULL,
      attempts integer NOT NULL DEFAULT 0,
      available_at timestamptz NOT NULL DEFAULT now(),
      lease_token uuid
    );
    CREATE INDEX notification_outbox_due ON notification_outbox(available_at,id)`);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE notification_outbox');
  }
}

module.exports = { NotificationOutbox1796256000063 };
