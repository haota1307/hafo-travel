class DefaultAgePolicy1796256000081 {
  name = 'DefaultAgePolicy1796256000081';

  async up(runner) {
    await runner.query(`
      ALTER TABLE age_policies
        ADD COLUMN is_default boolean NOT NULL DEFAULT false,
        ADD CONSTRAINT age_policies_default_active CHECK (NOT is_default OR active)
    `);
    await runner.query(`
      CREATE UNIQUE INDEX age_policies_single_default ON age_policies (is_default) WHERE is_default
    `);
    await runner.query(`
      INSERT INTO age_policies (id, name, child_min_age, adult_min_age, is_default)
      VALUES ('50a38e38-7225-4ace-9651-ec95c7934e5c', 'Tiêu chuẩn', 2, 12, true)
    `);
  }

  async down(runner) {
    await runner.query(`
      DELETE FROM age_policies WHERE id = '50a38e38-7225-4ace-9651-ec95c7934e5c'
    `);
    await runner.query('ALTER TABLE age_policies DROP COLUMN is_default');
  }
}

module.exports = { DefaultAgePolicy1796256000081 };
