class Notifications1798416000000 {
  name = 'Notifications1798416000000';

  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE notification_rollout (
        singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
        enabled_at timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO notification_rollout DEFAULT VALUES;
      CREATE TABLE notifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        message_id text NOT NULL UNIQUE,
        source text NOT NULL,
        occurrence_id text NOT NULL,
        type text NOT NULL,
        priority text NOT NULL,
        occurred_at timestamptz NOT NULL,
        target jsonb NOT NULL,
        data jsonb NOT NULL,
        UNIQUE(source,type,occurrence_id)
      );
      CREATE TABLE notification_recipients (
        notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
        user_id text NOT NULL,
        read_at timestamptz,
        deleted_at timestamptz,
        PRIMARY KEY(notification_id,user_id)
      );
      CREATE INDEX notification_recipients_inbox ON notification_recipients(user_id,notification_id) WHERE deleted_at IS NULL;
      CREATE INDEX notifications_newest ON notifications(occurred_at DESC,id DESC)
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(
      'DROP TABLE notification_recipients,notifications,notification_rollout',
    );
  }
}

module.exports = { Notifications1798416000000 };
