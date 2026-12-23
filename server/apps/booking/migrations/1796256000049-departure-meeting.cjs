class DepartureMeeting1796256000049 {
  name = 'DepartureMeeting1796256000049';

  async up(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE departures
        ADD COLUMN meeting_details jsonb,
        ADD COLUMN meeting_revision integer NOT NULL DEFAULT 0 CHECK (meeting_revision >= 0),
        ADD CONSTRAINT departure_meeting_complete CHECK (
          meeting_details IS NULL OR (
            jsonb_typeof(meeting_details) = 'object'
            AND jsonb_typeof(meeting_details->'date') = 'string'
            AND meeting_details->>'date' IN (
              to_char(departure_date, 'YYYY-MM-DD'),
              to_char(departure_date - 1, 'YYYY-MM-DD')
            )
            AND jsonb_typeof(meeting_details->'time') = 'string'
            AND meeting_details->>'time' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
            AND jsonb_typeof(meeting_details->'locationName') = 'string'
            AND length(btrim(meeting_details->>'locationName')) BETWEEN 1 AND 160
            AND jsonb_typeof(meeting_details->'address') = 'string'
            AND length(btrim(meeting_details->>'address')) BETWEEN 1 AND 300
          ) IS TRUE
        );
    `);
  }

  async down(queryRunner) {
    await queryRunner.query(`
      ALTER TABLE departures DROP CONSTRAINT departure_meeting_complete,
        DROP COLUMN meeting_details, DROP COLUMN meeting_revision;
    `);
  }
}

module.exports = { DepartureMeeting1796256000049 };
