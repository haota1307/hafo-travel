import {
  Controller,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  KafkaCommand,
  KafkaEvent,
  KafkaRetryableError,
  KafkaService,
  indexKnowledge,
  knowledgeIndexGroup,
  knowledgeChanged,
  type KafkaMessageContext,
} from '@common/kafka';
import type { KnowledgeChange } from '@common/interfaces/kafka/knowledge.dto';
import { KnowledgeService } from '@ai-agent/tools/services/knowledge.service';

@Controller()
export class KnowledgeConsumer
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private readonly logger = new Logger(KnowledgeConsumer.name);

  constructor(
    private readonly db: DataSource,
    private readonly knowledge: KnowledgeService,
    private readonly kafka: KafkaService,
  ) {}

  @KafkaEvent(knowledgeChanged)
  async receive(
    { kind, key, locale, version, removed }: KnowledgeChange,
    context?: KafkaMessageContext,
  ) {
    if (
      context &&
      context.metadata.source !== (kind === 'tour' ? 'booking' : 'identity')
    ) {
      return;
    }

    const due = removed ? null : new Date(Date.now() + 30_000);
    await this.db.query(
      `INSERT INTO knowledge_documents(
         source_type, source_key, locale, title, path, version,
         source_revision, hidden, pending, due_at, process_id
       ) VALUES ($1, $2, $3, $2, '', '', $4, $5, NOT $5, $6, $7)
       ON CONFLICT(source_type, source_key, locale) DO UPDATE
       SET source_revision = $4, hidden = $5, pending = NOT $5, due_at = $6,
           failed = false, updated_at = now(), process_id = $7
       WHERE knowledge_documents.source_revision < $4`,
      [
        kind,
        key,
        locale,
        version,
        removed,
        due,
        context?.metadata.processId ?? null,
      ],
    );
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      this.running ??= this.flush(new Date(Date.now()))
        .catch(() => this.logger.warn('Knowledge dispatch unavailable'))
        .finally(() => {
          this.running = undefined;
        });
    }, 1000);
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  async flush(now: Date) {
    const entries = await this.db.query<
      (KnowledgeChange & { processId?: string })[]
    >(
      `WITH due AS (
         SELECT id FROM knowledge_documents WHERE due_at <= $1
         ORDER BY due_at LIMIT 30 FOR UPDATE SKIP LOCKED
       ), claimed AS (
         UPDATE knowledge_documents d SET due_at = $1::timestamptz + interval '30 seconds'
         FROM due WHERE d.id = due.id RETURNING d.*
       )
       SELECT source_type AS kind, source_key AS key, locale, source_revision::float8 AS version,
              hidden AS removed, process_id AS "processId"
       FROM claimed`,
      [now],
    );

    for (const { processId, ...change } of entries) {
      const { kind, key, locale, version } = change;
      await this.kafka.sendCommand(indexKnowledge, change, {
        key: [kind, key, locale].join(':'),
        processId: processId ?? undefined,
      });
      await this.db.query(
        `UPDATE knowledge_documents SET due_at = NULL
         WHERE source_type = $1 AND source_key = $2 AND locale = $3 AND source_revision = $4`,
        [kind, key, locale, version],
      );
    }
  }

  @KafkaCommand(indexKnowledge, { groupId: knowledgeIndexGroup })
  async index(change: KnowledgeChange, context?: KafkaMessageContext) {
    if (context && context.metadata.source !== 'ai-agent') {
      return;
    }

    try {
      await this.knowledge.indexChange(change, {
        processId: context?.metadata.processId,
        signal: context?.signal,
      });
    } catch {
      throw new KafkaRetryableError('Knowledge indexing failed');
    }
  }
}
