import { createHash } from 'node:crypto';
import { ConflictException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export type SourceKey = { kind: string; key: string; locale: string };

export type Document = SourceKey & {
  path: string;
  title: string;
  chunks: string[];
};

@Injectable()
export class ToolsRepository {
  constructor(private readonly db: DataSource) {}

  async revisionFor({ kind, key, locale }: SourceKey) {
    const rows = await this.db.query<
      {
        revision: number;
        hidden: boolean;
        pending: boolean;
        scheduled: boolean;
      }[]
    >(
      'SELECT source_revision::float8 AS revision,hidden,pending,due_at IS NOT NULL AS scheduled FROM knowledge_documents WHERE source_type=$1 AND source_key=$2 AND locale=$3',
      [kind, key, locale],
    );

    return rows.at(0);
  }

  async missing(doc: Document, model: string) {
    const rows: { content: string }[] = await this.db.query(
      `SELECT c.content
       FROM document_chunks c
       JOIN knowledge_documents d ON c.document_id = d.id
       WHERE d.source_type = $1 AND d.source_key = $2 AND d.locale = $3 AND c.model = $4`,
      [doc.kind, doc.key, doc.locale, model],
    );
    const stored = new Set(rows.map((row) => row.content));

    return doc.chunks.filter((text) => !stored.has(text));
  }

  async replace(
    doc: Document,
    model: string,
    changed: string[],
    vectors: string[],
    revision?: string,
    sourceRevision = 0,
  ) {
    const version = createHash('sha256')
      .update(JSON.stringify([doc.title, doc.chunks]))
      .digest('hex');

    await this.db.transaction(async (manager) => {
      let id: string;

      if (doc.kind === 'manual') {
        const [rows] = await manager.query(
          `UPDATE knowledge_documents
           SET enabled = true, failed = false, updated_at = now()
           WHERE source_type = 'manual' AND source_key = $1 AND locale = $2 AND version = $3
           RETURNING id`,
          [doc.key, doc.locale, revision],
        );

        if (!rows.length) {
          throw new ConflictException('Document changed during indexing');
        }

        id = rows[0].id;
      } else {
        const [row] = await manager.query(
          `INSERT INTO knowledge_documents(source_type, source_key, locale, path, title, version)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT(source_type, source_key, locale) DO UPDATE
           SET path = excluded.path, title = excluded.title, version = excluded.version,
               failed = false,hidden=false,pending=false,due_at=NULL, updated_at = now() WHERE knowledge_documents.source_revision=$7
           RETURNING id`,
          [
            doc.kind,
            doc.key,
            doc.locale,
            doc.path,
            doc.title,
            version,
            sourceRevision,
          ],
        );

        if (!row) {
          return;
        }

        id = row.id;
      }

      await manager.query(
        `DELETE FROM document_chunks
         WHERE document_id = $1 AND (model <> $2 OR NOT(content = ANY($3::text[])))`,
        [id, model, doc.chunks],
      );

      if (changed.length) {
        await manager.query(
          `INSERT INTO document_chunks(document_id, model, content, embedding)
           SELECT $1, $2, content, embedding::vector
           FROM unnest($3::text[], $4::text[]) AS data(content, embedding)
           ON CONFLICT(document_id, content) DO UPDATE
           SET model = excluded.model, embedding = excluded.embedding`,
          [id, model, changed, vectors],
        );
      }
    });
  }

  async prune(kind: string, locale: string, keys: string[]) {
    await this.db.query(
      `UPDATE knowledge_documents SET hidden=true,updated_at=now()
       WHERE source_type = $1 AND locale = $2 AND NOT(source_key = ANY($3::text[])) AND NOT pending AND NOT hidden`,
      [kind, locale, keys],
    );
  }

  async revision(locale: string) {
    const [row] = await this.db.query<{ revision: string }[]>(
      `SELECT concat(current_database(),':',current_schema(),':',count(*),':',max(updated_at)::text) AS revision
       FROM knowledge_documents WHERE locale=$1 AND enabled AND NOT failed AND NOT hidden AND NOT pending`,
      [locale],
    );

    return row.revision;
  }

  async search(
    locale: string,
    slug: string | undefined,
    query: string,
    model: string,
    vector: string,
  ): Promise<(SourceKey & { content: string; similarity: number })[]> {
    return this.db.query(
      `WITH scored AS (
         SELECT d.source_type AS kind, d.source_key AS key, d.locale, c.content,
                ts_rank_cd(c.search, plainto_tsquery('simple', $3)) AS lexical,
                1 - (c.embedding <=> $5::vector) AS semantic
         FROM knowledge_documents d
         JOIN document_chunks c ON d.id = c.document_id
         WHERE d.enabled AND NOT d.failed AND NOT d.hidden AND NOT d.pending AND d.locale = $1
           AND ($2::text IS NULL OR (d.source_type = 'tour' AND d.source_key = $2))
           AND c.model = $4
       )
       SELECT kind, key, locale, content, semantic AS similarity
       FROM scored
       WHERE lexical > 0 OR semantic >= 0.35
       ORDER BY (lexical * 5 + semantic) DESC
       LIMIT 8`,
      [locale, slug ?? null, query, model, vector],
    );
  }
}
