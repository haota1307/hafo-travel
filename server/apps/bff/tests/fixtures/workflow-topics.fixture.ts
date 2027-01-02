export function workflowTopics() {
  const actual = jest.requireActual('@common/kafka');
  const suffix = jest
    .requireActual('node:crypto')
    .randomUUID()
    .replaceAll('-', '');
  const { EmailCommand, EmailResult } = jest.requireActual(
    '@common/interfaces/kafka/email.dto',
  );
  const { KnowledgeChange } = jest.requireActual(
    '@common/interfaces/kafka/knowledge.dto',
  );

  return {
    ...actual,
    knowledgeIndexGroup: 'index-' + suffix,
    sendEmail: actual.defineKafkaTopic(
      'test' + suffix + '.command.send.v1',
      'command',
      EmailCommand,
      'notification-' + suffix,
    ),
    emailDeliveryResult: actual.defineKafkaTopic(
      'test' + suffix + '.event.result.v1',
      'event',
      EmailResult,
    ),
    knowledgeChanged: actual.defineKafkaTopic(
      'test' + suffix + '.event.changed.v1',
      'event',
      KnowledgeChange,
    ),
    indexKnowledge: actual.defineKafkaTopic(
      'test' + suffix + '.command.index.v1',
      'command',
      KnowledgeChange,
      'index-' + suffix,
    ),
  };
}
