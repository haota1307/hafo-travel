class CreateDestinations1796256000070 {
  name = 'CreateDestinations1796256000070';

  async up(runner) {
    await runner.query(`
      CREATE TABLE destinations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name_vi varchar(160) NOT NULL CHECK (btrim(name_vi) <> ''),
        name_en varchar(160) NOT NULL CHECK (btrim(name_en) <> ''),
        description text NOT NULL DEFAULT '',
        active boolean NOT NULL DEFAULT true,
        image jsonb
      )
    `);
  }

  async down(runner) {
    await runner.query('DROP TABLE destinations');
  }
}

module.exports = { CreateDestinations1796256000070 };
