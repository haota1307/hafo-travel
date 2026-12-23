class DepartureOperations1796256000046 {
  name = 'DepartureOperations1796256000046';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE departures
        ADD COLUMN operation_status varchar(16) NOT NULL DEFAULT 'preparing'
          CHECK (operation_status IN ('preparing', 'gathering', 'departed')),
        ADD COLUMN operation_revision integer NOT NULL DEFAULT 0
          CHECK (operation_revision >= 0);

      CREATE TABLE departure_operation_history (
        id uuid PRIMARY KEY,
        departure_id uuid NOT NULL REFERENCES departures(id),
        occurred_at timestamptz NOT NULL,
        actor_user_id varchar(128),
        action varchar(100) NOT NULL,
        details jsonb NOT NULL
      );

      CREATE INDEX departure_operation_history_departure_occurred_idx
        ON departure_operation_history (departure_id, occurred_at DESC, id DESC);
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP TABLE departure_operation_history;
      ALTER TABLE departures DROP COLUMN operation_revision, DROP COLUMN operation_status;
    `);
  }
}

module.exports = { DepartureOperations1796256000046 };
