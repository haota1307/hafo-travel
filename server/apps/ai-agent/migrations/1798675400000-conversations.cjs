class Conversations1798675400000 {
  async up(runner) {
    await runner.query(`CREATE TABLE conversations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL,
 title text NOT NULL,
 summary text NOT NULL DEFAULT '',
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX user_conversations ON conversations(user_id,updated_at DESC);
CREATE INDEX conversation_expiry ON conversations(updated_at);
CREATE TABLE messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
 message text NOT NULL,
 reply jsonb NOT NULL
);
CREATE INDEX conversation_history ON messages(conversation_id,id);`);
  }

  async down(runner) {
    await runner.query(`DROP TABLE messages,conversations`);
  }
}

module.exports = { Conversations1798675400000 };
