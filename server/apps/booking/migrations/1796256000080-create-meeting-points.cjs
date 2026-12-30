class CreateMeetingPoints1796256000080 {
  name = 'CreateMeetingPoints1796256000080';

  async up(runner) {
    await runner.query(`
      CREATE TABLE meeting_points (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name_vi varchar(160) NOT NULL CHECK (btrim(name_vi) <> ''),
        name_en varchar(160) NOT NULL DEFAULT '',
        address varchar(300) NOT NULL CHECK (btrim(address) <> ''),
        maps_url varchar(1000) NOT NULL DEFAULT '',
        directions_vi varchar(1000) NOT NULL CHECK (btrim(directions_vi) <> ''),
        directions_en varchar(1000) NOT NULL DEFAULT '',
        active boolean NOT NULL DEFAULT true
      )
    `);
    await runner.query(`
      CREATE UNIQUE INDEX meeting_points_name_address_unique
      ON meeting_points (lower(name_vi), lower(address))
    `);
  }

  async down(runner) {
    await runner.query('DROP TABLE meeting_points');
  }
}

module.exports = { CreateMeetingPoints1796256000080 };
