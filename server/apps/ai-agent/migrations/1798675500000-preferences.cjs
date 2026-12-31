class Preferences1798675500000 {
  async up(runner) {
    await runner.query(`CREATE TABLE user_memories (
 id uuid PRIMARY KEY,
 user_id text NOT NULL,
 preference text NOT NULL,
 UNIQUE(user_id,preference)
);`);
  }

  async down(runner) {
    await runner.query(`DROP TABLE user_memories`);
  }
}

module.exports = { Preferences1798675500000 };
