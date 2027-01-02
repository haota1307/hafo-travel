import { KnowledgeChange } from '@common/interfaces/kafka/knowledge.dto';
import { defineKafkaTopic } from './kafka-topic';

export const knowledgeChanged = defineKafkaTopic(
  'knowledge.event.changed.v1',
  'event',
  KnowledgeChange,
);
export const knowledgeIndexGroup = 'ai-agent-index';
export const indexKnowledge = defineKafkaTopic(
  'knowledge.command.index.v1',
  'command',
  KnowledgeChange,
  knowledgeIndexGroup,
);
