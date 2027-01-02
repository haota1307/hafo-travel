class KnowledgeEvents1798675700000 {
  async up(runner) {
    await runner.query(`ALTER TABLE knowledge_documents ADD COLUMN source_revision bigint NOT NULL DEFAULT 0, ADD COLUMN hidden boolean NOT NULL DEFAULT false,ADD COLUMN pending boolean NOT NULL DEFAULT false,ADD COLUMN due_at timestamptz,ADD COLUMN process_id text;
CREATE INDEX knowledge_due ON knowledge_documents(due_at) WHERE due_at IS NOT NULL`);
  }
  async down(runner) {
    await runner.query(
      'ALTER TABLE knowledge_documents DROP COLUMN source_revision,DROP COLUMN hidden,DROP COLUMN pending,DROP COLUMN due_at,DROP COLUMN process_id',
    );
  }
}

module.exports = { KnowledgeEvents1798675700000 };
