import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import type {
  KnowledgeItem,
  KnowledgeDraft,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import type { SourceKey } from '@ai-agent/tools/repositories/tools.repository';

const summary = `d.id::text AS id, d.source_type AS kind, d.locale, d.title, d.path,
  d.updated_at AS "updatedAt", count(c.document_id)::int AS chunks,
  CASE WHEN d.failed THEN 'failed' WHEN NOT d.enabled THEN 'disabled'
       WHEN d.pending OR count(c.document_id)=0 THEN 'empty' ELSE 'ready' END AS status`;
const documents = `FROM knowledge_documents d LEFT JOIN document_chunks c ON d.id=c.document_id`;

type Row = Omit<KnowledgeItem, 'updatedAt'> & { updatedAt: Date };

type ActivationCandidate = {
  id: string;
  version: string;
  updatedAt: Date;
  content: string;
  stored: string[];
};

function toItem(row: Row): KnowledgeItem {
  return {
    id: row.id,
    kind: row.kind,
    locale: row.locale,
    title: row.title,
    path: row.path,
    status: row.status,
    chunks: row.chunks,
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class KnowledgeRepository {
  constructor(private readonly db: DataSource) {}

  async list() {
    const rows: Row[] = await this.db.query(
      `SELECT ${summary} ${documents} WHERE NOT d.hidden GROUP BY d.id ORDER BY d.updated_at DESC,d.id DESC`,
    );

    return rows.map(toItem);
  }

  async read(id: string) {
    const rows: (Row & { content: string })[] = await this.db.query(
      `SELECT ${summary},
              coalesce(d.content, string_agg(c.content, chr(10) ORDER BY c.content), '') AS content
       ${documents}
       WHERE d.id = $1 AND NOT d.hidden
       GROUP BY d.id`,
      [id],
    );
    const row = rows.at(0);

    if (!row) {
      throw new NotFoundException();
    }

    return { item: toItem(row), content: row.content };
  }

  async create({ title, locale, content }: KnowledgeDraft) {
    await this.db.query(
      `INSERT INTO knowledge_documents(source_type,source_key,title,locale,path,content,version,enabled)
      VALUES('manual',$1,$2,$3,'',$4,$5,false)`,
      [randomUUID(), title.trim(), locale, content.trim(), randomUUID()],
    );

    return { ok: true };
  }

  async source(id: string) {
    const rows: (SourceKey & {
      title: string;
      content: string | null;
      version: string;
    })[] = await this.db.query(
      `SELECT source_type AS kind, source_key AS key, title, locale, content, version
       FROM knowledge_documents
       WHERE id = $1 AND NOT hidden`,
      [id],
    );
    const source = rows.at(0);

    if (!source) {
      throw new NotFoundException();
    }

    return source;
  }

  async active({ key, locale }: SourceKey) {
    const rows: { title: string; content: string }[] = await this.db.query(
      `SELECT title, content
       FROM knowledge_documents
       WHERE source_key = $1 AND locale = $2
         AND source_type = 'manual' AND enabled AND NOT failed`,
      [key, locale],
    );

    return rows.at(0);
  }

  async outdated(model: string): Promise<{ id: string; version: string }[]> {
    return this.db.query(
      `SELECT id::text AS id,version FROM knowledge_documents d
       WHERE source_type='manual' AND enabled AND EXISTS (
         SELECT 1 FROM document_chunks c WHERE c.document_id=d.id AND c.model<>$1
       )`,
      [model],
    );
  }

  async activationCandidates(
    ids: string[],
    model: string,
  ): Promise<ActivationCandidate[]> {
    return this.db.query(
      `SELECT d.id::text AS id, d.version, d.updated_at AS "updatedAt", d.content,
         ARRAY(SELECT c.content FROM document_chunks c
               WHERE c.document_id=d.id AND c.model=$2) AS stored
       FROM knowledge_documents d
       WHERE d.id=ANY($1::bigint[]) AND d.source_type='manual' AND NOT d.enabled
       ORDER BY d.id`,
      [ids, model],
    );
  }

  async enableBatch(
    documents: { id: string; version: string; chunks: string[] }[],
    model: string,
    changed: { id: string; content: string; vector: string }[],
  ) {
    const ids = documents.map((doc) => doc.id);
    const versions = documents.map((doc) => doc.version);

    await this.db.transaction(async (manager) => {
      const [, count] = await manager.query(
        `UPDATE knowledge_documents d SET enabled=true,failed=false,updated_at=now()
         FROM unnest($1::bigint[], $2::text[]) AS selected(id,version)
         WHERE d.id=selected.id AND d.version=selected.version
           AND d.source_type='manual' AND NOT d.enabled`,
        [ids, versions],
      );

      if (count !== ids.length) {
        throw new ConflictException('Documents changed during indexing');
      }

      await manager.query(
        `DELETE FROM document_chunks c
         USING jsonb_to_recordset($1::jsonb) AS doc(id bigint, chunks text[])
         WHERE c.document_id=doc.id AND (c.model<>$2 OR NOT (c.content=ANY(doc.chunks)))`,
        [JSON.stringify(documents), model],
      );

      if (changed.length) {
        await manager.query(
          `INSERT INTO document_chunks(document_id,model,content,embedding)
           SELECT id,$1,content,vector::vector FROM unnest($2::bigint[], $3::text[], $4::text[])
             AS data(id,content,vector)
           ON CONFLICT(document_id,content) DO UPDATE SET model=excluded.model,embedding=excluded.embedding`,
          [
            model,
            changed.map((item) => item.id),
            changed.map((item) => item.content),
            changed.map((item) => item.vector),
          ],
        );
      }
    });
  }

  async activationFailed(id: string, version: string) {
    await this.db.query(
      `UPDATE knowledge_documents SET failed=true,updated_at=now()
       WHERE id=$1 AND source_type='manual' AND version=$2 AND NOT enabled`,
      [id, version],
    );
  }

  async markFailed(
    { kind, key, locale }: SourceKey,
    title: string,
    path: string,
    sourceRevision: number,
  ) {
    await this.db.query(
      `INSERT INTO knowledge_documents(source_type,source_key,locale,path,title,version,failed)
      VALUES($1,$2,$3,$4,$5,'',true)
      ON CONFLICT(source_type,source_key,locale) DO UPDATE SET failed=true,updated_at=now() WHERE knowledge_documents.source_revision=$6 AND NOT knowledge_documents.hidden`,
      [kind, key, locale, path, title, sourceRevision],
    );
  }

  async disableBatch(selected: ReadonlyMap<string, string>) {
    return this.db.transaction(async (manager) => {
      const [, count] = await manager.query(
        `UPDATE knowledge_documents d SET enabled=false, failed=false,
           version=gen_random_uuid()::text, updated_at=now()
         FROM unnest($1::bigint[], $2::timestamptz[]) AS selection(id,updated_at)
         WHERE d.id=selection.id AND d.source_type='manual' AND d.enabled AND NOT d.failed
           AND date_trunc('milliseconds', d.updated_at)=selection.updated_at`,
        [[...selected.keys()], [...selected.values()]],
      );

      if (count !== selected.size) {
        throw new ConflictException('Document selection has changed');
      }

      return { ok: true };
    });
  }

  async disable(id: string) {
    const [, count] = await this.db.query(
      `UPDATE knowledge_documents SET enabled=false, failed=false,
     version=$2, updated_at=now() WHERE id=$1 AND source_type='manual'`,
      [id, randomUUID()],
    );

    if (!count) {
      throw new NotFoundException();
    }

    return { ok: true };
  }

  async update(id: string, { title, locale, content }: KnowledgeDraft) {
    return this.db.transaction(async (manager) => {
      const [, count] = await manager.query(
        `UPDATE knowledge_documents SET title=$2, locale=$3, content=$4,
      version=$5,enabled=false,failed=false,updated_at=now() WHERE id=$1 AND source_type='manual'`,
        [id, title.trim(), locale, content.trim(), randomUUID()],
      );

      if (!count) {
        throw new NotFoundException();
      }

      await manager.query('DELETE FROM document_chunks WHERE document_id=$1', [
        id,
      ]);

      return { ok: true };
    });
  }

  async remove(id: string) {
    const [, count] = await this.db.query(
      "DELETE FROM knowledge_documents WHERE id=$1 AND source_type='manual'",
      [id],
    );

    if (!count) {
      throw new NotFoundException();
    }

    return { ok: true };
  }
}
