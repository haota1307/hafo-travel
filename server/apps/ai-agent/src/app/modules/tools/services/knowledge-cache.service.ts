import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { RedisProvider } from '@common/configuration/redis.config';
import type { TurnMetrics } from '@ai-agent/agent/domain/turn-metrics';

@Injectable()
export class KnowledgeCache {
  private readonly client;

  constructor(redis: RedisProvider) {
    this.client = redis.createClient({
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      commandTimeout: 1000,
      connectTimeout: 1500,
      retryStrategy: () => 1000,
    });
    this.client.on('error', () => undefined);
  }

  get available() {
    return this.client.status === 'ready';
  }

  async read<T>(
    scope: 'embedding' | 'matches',
    parts: (string | undefined)[],
    metrics: TurnMetrics | undefined,
    load: () => Promise<T>,
  ): Promise<T> {
    if (!this.available) {
      return load();
    }

    const hash = createHash('sha256')
      .update(JSON.stringify(parts))
      .digest('hex');
    const key = 'assistant:' + scope + ':' + hash;

    if (metrics) {
      metrics.cacheReads++;
    }

    try {
      const value = await this.client.get(key);

      if (value !== null) {
        const result = JSON.parse(value) as T;

        if (metrics) {
          metrics.cacheHits++;
        }

        return result;
      }
    } catch {
      return load();
    }

    const result = await load();
    const ttl = scope === 'embedding' ? 86400 : 300;
    await this.client
      .set(key, JSON.stringify(result), 'EX', ttl)
      .catch(() => undefined);

    return result;
  }
}
