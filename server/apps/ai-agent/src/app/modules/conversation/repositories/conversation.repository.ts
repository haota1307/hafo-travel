import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';

import type {
  Preference,
  AssistantReply,
  ConversationKey,
  ConversationTitle,
  ConversationTurn,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';

const active = "updated_at > now() - interval '90 days'";

@Injectable()
export class ConversationRepository {
  constructor(private readonly db: DataSource) {}

  purge() {
    return this.db.query(
      'DELETE FROM conversations WHERE NOT (' + active + ')',
    );
  }

  list(userId: string): Promise<ConversationTitle[]> {
    return this.db.query(
      `SELECT id, title
       FROM conversations
       WHERE user_id = $1 AND ${active}
       ORDER BY updated_at DESC`,
      [userId],
    );
  }

  async read({ userId, id }: ConversationKey, limit?: number) {
    const rows: { summary: string; message: string; reply: AssistantReply }[] =
      await this.db.query(
        `SELECT summary, message, reply
         FROM conversations c
         JOIN messages t ON c.id = t.conversation_id
         WHERE c.user_id = $1 AND c.id = $2 AND ${active}
         ORDER BY t.id DESC
         LIMIT $3`,
        [userId, id, limit ?? null],
      );

    if (!rows.length) {
      throw new NotFoundException('Conversation not found');
    }

    const turns: ConversationTurn[] = rows
      .reverse()
      .map(({ message, reply }) => ({ message, reply }));

    return { summary: rows[0].summary, turns };
  }

  async append(
    userId: string,
    id: string | undefined,
    turn: ConversationTurn,
    summary: string,
  ): Promise<string> {
    return this.db.transaction(async (manager) => {
      const rows = id
        ? await manager.query(
            `UPDATE conversations
             SET summary = $3, updated_at = now()
             WHERE user_id = $1 AND id = $2 AND ${active}
             RETURNING id`,
            [userId, id, summary],
          )
        : await manager.query(
            `INSERT INTO conversations(user_id, title, summary)
             VALUES ($1, $2, $3)
             RETURNING id`,
            [userId, turn.message.slice(0, 80), summary],
          );
      const key = id ? rows[0][0]?.id : rows[0]?.id;

      if (!key) {
        throw new NotFoundException('Conversation not found');
      }

      await manager.query(
        'INSERT INTO messages(conversation_id, message, reply) VALUES ($1, $2, $3)',
        [key, turn.message, turn.reply],
      );

      return key;
    });
  }

  async delete({ userId, id }: ConversationKey) {
    const [, count] = await this.db.query(
      `DELETE FROM conversations WHERE user_id=$1 AND id=$2 AND ${active}`,
      [userId, id],
    );

    if (!count) {
      throw new NotFoundException('Conversation not found');
    }

    return { ok: true };
  }

  preferences(userId: string): Promise<Preference[]> {
    return this.db.query(
      `SELECT id, preference AS text
       FROM user_memories
       WHERE user_id = $1
       ORDER BY preference`,
      [userId],
    );
  }

  async confirm({ userId, id }: ConversationKey) {
    const rows = await this.db.query(
      `INSERT INTO user_memories(id, user_id, preference)
       SELECT $2::uuid, $1, t.reply->'preference'->>'text'
       FROM messages t
       JOIN conversations c ON t.conversation_id = c.id
       WHERE c.user_id = $1 AND t.reply->'preference'->>'id' = $2::text AND ${active}
       ON CONFLICT(user_id, preference) DO UPDATE SET preference = excluded.preference
       RETURNING id`,
      [userId, id],
    );

    if (!rows.length) {
      throw new NotFoundException('Suggestion not found');
    }

    return { ok: true };
  }

  async forget({ userId, id }: ConversationKey) {
    const [, count] = await this.db.query(
      'DELETE FROM user_memories WHERE user_id=$1 AND id=$2',
      [userId, id],
    );

    if (!count) {
      throw new NotFoundException('Preference not found');
    }

    return { ok: true };
  }
}
