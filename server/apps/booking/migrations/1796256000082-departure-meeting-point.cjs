class DepartureMeetingPoint1796256000082 {
  name = 'DepartureMeetingPoint1796256000082';

  async up(runner) {
    await runner.query(`
      ALTER TABLE departures
        ADD COLUMN meeting_point_id uuid REFERENCES meeting_points(id) ON DELETE RESTRICT,
        ADD COLUMN meeting_point_source jsonb,
        ADD CONSTRAINT departure_meeting_source CHECK (
          (meeting_point_id IS NULL AND meeting_point_source IS NULL) OR
          (meeting_details IS NOT NULL AND meeting_point_id IS NOT NULL
            AND (meeting_point_source->>'id' = meeting_point_id::text) IS TRUE)
        )
    `);
    await runner.query(
      'CREATE INDEX departures_meeting_point_idx ON departures (meeting_point_id) WHERE meeting_point_id IS NOT NULL',
    );
  }

  async down(runner) {
    await runner.query(`
      ALTER TABLE departures
        DROP CONSTRAINT departure_meeting_source,
        DROP COLUMN meeting_point_id,
        DROP COLUMN meeting_point_source
    `);
  }
}

module.exports = { DepartureMeetingPoint1796256000082 };
