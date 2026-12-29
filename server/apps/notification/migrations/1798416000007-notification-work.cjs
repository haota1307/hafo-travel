class NotificationWork1798416000007 {
  name = 'NotificationWork1798416000007';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE notifications ADD COLUMN work_key text,
        ADD COLUMN work_version bigint,
        ADD COLUMN work_action text;
      CREATE UNIQUE INDEX notifications_work ON notifications(source, work_key, work_version)
        WHERE work_key IS NOT NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE notifications DROP COLUMN work_key, DROP COLUMN work_version, DROP COLUMN work_action
    `);
  }
}

module.exports = { NotificationWork1798416000007 };
