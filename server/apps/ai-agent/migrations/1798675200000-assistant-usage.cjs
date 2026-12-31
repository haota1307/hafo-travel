class AssistantUsage1798675200000 {
  async up(runner) {
    await runner.query(`CREATE TABLE token_usage (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 request_id text NOT NULL,
 model text NOT NULL,
 input_tokens integer NOT NULL,
 output_tokens integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
 )`);
  }

  async down(runner) {
    await runner.query('DROP TABLE token_usage');
  }
}

module.exports = { AssistantUsage1798675200000 };
