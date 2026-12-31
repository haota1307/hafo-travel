class Knowledge1798675300000 {
  async up(runner) {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE knowledge_documents (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 source_type text NOT NULL,
 source_key text NOT NULL,
 locale text NOT NULL,
 path text NOT NULL,
 title text NOT NULL,
 version text NOT NULL,
 UNIQUE(source_type,source_key,locale)
);
CREATE TABLE document_chunks (
 document_id bigint NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
 content text NOT NULL,
 model text NOT NULL,
 embedding vector(512) NOT NULL,
 search tsvector GENERATED ALWAYS AS (to_tsvector('simple',content)) STORED,
 PRIMARY KEY(document_id,content)
);
CREATE INDEX document_text_search ON document_chunks USING gin(search);`);
  }

  async down(runner) {
    await runner.query(`DROP TABLE document_chunks,knowledge_documents`);
  }
}

module.exports = { Knowledge1798675300000 };
