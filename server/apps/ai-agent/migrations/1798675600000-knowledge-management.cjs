class KnowledgeManagement1798675600000 {
  async up(runner) {
    await runner.query(`ALTER TABLE knowledge_documents
      ADD COLUMN content text,
      ADD COLUMN enabled boolean NOT NULL DEFAULT true,
      ADD COLUMN failed boolean NOT NULL DEFAULT false,
      ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now()`);
  }

  async down(runner) {
    await runner.query(`DELETE FROM knowledge_documents WHERE source_type='manual';
      ALTER TABLE knowledge_documents DROP COLUMN content, DROP COLUMN enabled,
      DROP COLUMN failed, DROP COLUMN updated_at`);
  }
}

module.exports = { KnowledgeManagement1798675600000 };
