class TourKnowledge1796256000087 {
  async up(runner) {
    await runner.query(`CREATE TABLE tour_knowledge_outbox(
version bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
id uuid NOT NULL DEFAULT gen_random_uuid(), slug text NOT NULL,locale text NOT NULL,removed boolean NOT NULL,
process_id text NOT NULL,available_at timestamptz NOT NULL DEFAULT now(),attempts integer NOT NULL DEFAULT 0,lease_token uuid,lease_expires_at timestamptz)`);
  }
  async down(runner) {
    await runner.query('DROP TABLE tour_knowledge_outbox');
  }
}

module.exports = { TourKnowledge1796256000087 };
