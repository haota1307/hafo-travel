class CreateAgePolicies1796256000079 {
  name = 'CreateAgePolicies1796256000079';

  async up(runner) {
    await runner.query(`
      CREATE TABLE age_policies (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(160) NOT NULL CHECK (btrim(name) <> ''),
        child_min_age integer NOT NULL CHECK (child_min_age > 0),
        adult_min_age integer NOT NULL CHECK (adult_min_age > child_min_age),
        active boolean NOT NULL DEFAULT true
      )
    `);
    await runner.query(`
      CREATE UNIQUE INDEX age_policies_name_unique ON age_policies (lower(name))
    `);
  }

  async down(runner) {
    await runner.query('DROP TABLE age_policies');
  }
}

module.exports = { CreateAgePolicies1796256000079 };
