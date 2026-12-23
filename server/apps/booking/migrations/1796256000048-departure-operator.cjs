class DepartureOperator1796256000048 {
  name = 'DepartureOperator1796256000048';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE departures
        ADD COLUMN operator_id varchar(128),
        ADD COLUMN operator_name varchar(255),
        ADD CONSTRAINT departure_operator_pair
          CHECK ((operator_id IS NULL) = (operator_name IS NULL));

      CREATE INDEX departures_operator_id_idx ON departures (operator_id)
        WHERE deleted_at IS NULL AND operator_id IS NOT NULL;
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      DROP INDEX departures_operator_id_idx;
      ALTER TABLE departures
        DROP CONSTRAINT departure_operator_pair,
        DROP COLUMN operator_id,
        DROP COLUMN operator_name;
    `);
  }
}

module.exports = { DepartureOperator1796256000048 };
