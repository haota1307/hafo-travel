const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { loadEnvFile } = require('node:process');
const { setTimeout: delay } = require('node:timers/promises');

const { ConfigResourceTypes, Kafka, logLevel } = require('kafkajs');

const exampleTopics = require('./kafka-example-topics.json');

const dayMs = 24 * 60 * 60 * 1000;
const topicDefaults = {
  numPartitions: 3,
  replicationFactor: 1,
  'min.insync.replicas': 1,
  'cleanup.policy': 'delete',
  'retention.ms': 7 * dayMs,
};

function desiredTopics() {
  const definitions = {};

  for (const [topic, groups] of Object.entries(exampleTopics)) {
    definitions[topic] = topicDefaults;

    for (const group of groups) {
      definitions[`${topic}.${group}.dlt`] = {
        ...topicDefaults,
        'retention.ms': 30 * dayMs,
      };
      definitions[`${topic}.${group}.replay`] = topicDefaults;
    }
  }

  const overrides = JSON.parse(process.env.KAFKA_TOPIC_OVERRIDES || '{}');

  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw new Error('KAFKA_TOPIC_OVERRIDES must be an object keyed by topic');
  }

  for (const [topic, options] of Object.entries(overrides)) {
    if (!Object.hasOwn(definitions, topic)) {
      throw new Error(`Unknown topic in KAFKA_TOPIC_OVERRIDES: ${topic}`);
    }

    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new Error(`Topic overrides must be an object for ${topic}`);
    }

    for (const [option, value] of Object.entries(options)) {
      if (!Object.hasOwn(topicDefaults, option)) {
        throw new Error(`Unknown Kafka topic option for ${topic}: ${option}`);
      }

      const valid =
        option === 'cleanup.policy'
          ? ['delete', 'compact', 'compact,delete'].includes(value)
          : Number.isSafeInteger(value) &&
            (option === 'retention.ms' ? value >= -1 : value > 0);

      if (!valid) {
        throw new Error(`Invalid Kafka topic option for ${topic}: ${option}`);
      }
    }

    definitions[topic] = { ...definitions[topic], ...options };

    if (
      definitions[topic]['min.insync.replicas'] >
      definitions[topic].replicationFactor
    ) {
      throw new Error(
        `Minimum in-sync replicas exceeds replica count for ${topic}`,
      );
    }
  }

  return Object.entries(definitions).map(([topic, options]) => {
    const { numPartitions, replicationFactor, ...configs } = options;

    return {
      topic,
      numPartitions,
      replicationFactor,
      configEntries: Object.entries(configs).map(([name, value]) => ({
        name,
        value: String(value),
      })),
    };
  });
}

async function readTopicState(admin, desired) {
  const topics = desired.map(({ topic }) => topic);
  const configs = {
    resources: desired.map(({ topic, configEntries }) => ({
      type: ConfigResourceTypes.TOPIC,
      name: topic,
      configNames: configEntries.map(({ name }) => name),
    })),
  };

  for (let attempt = 1; ; attempt += 1) {
    try {
      const { topics: metadata } = await admin.fetchTopicMetadata({ topics });
      const { resources } = await admin.describeConfigs(configs);

      return { metadata, resources };
    } catch (error) {
      const type = error.cause?.type ?? error.type;

      if (type !== 'UNKNOWN_TOPIC_OR_PARTITION' || attempt >= 30) {
        throw error;
      }

      await delay(500);
    }
  }
}

async function reportDrift(admin, desired) {
  const { metadata, resources } = await readTopicState(admin, desired);

  for (const definition of desired) {
    const { topic, numPartitions, replicationFactor, configEntries } =
      definition;
    const { partitions } = metadata.find(({ name }) => name === topic);
    const { configEntries: currentConfigs } = resources.find(
      ({ resourceName }) => resourceName === topic,
    );
    const replicaCounts = new Set(
      partitions.map(({ replicas }) => replicas.length),
    );

    if (partitions.length !== numPartitions) {
      console.warn(
        `${topic}: numPartitions is ${partitions.length}; expected ${numPartitions}`,
      );
    }

    if (replicaCounts.size !== 1 || !replicaCounts.has(replicationFactor)) {
      console.warn(
        `${topic}: replicationFactor is ${[...replicaCounts].join(', ')}; expected ${replicationFactor}`,
      );
    }

    for (const { name, value } of configEntries) {
      const actual = currentConfigs.find(
        ({ configName }) => configName === name,
      )?.configValue;

      if (actual !== value) {
        console.warn(`${topic}: ${name} is ${actual}; expected ${value}`);
      }
    }
  }
}

async function initialize() {
  const envPath = resolve(__dirname, '../.env');

  if (existsSync(envPath)) {
    loadEnvFile(envPath);
  }

  const brokers = (process.env.KAFKA_INIT_BROKERS ?? '127.0.0.1:9092')
    .split(',')
    .map((broker) => broker.trim())
    .filter(Boolean);
  const desired = desiredTopics();
  const admin = new Kafka({
    clientId: 'kafka-init',
    brokers,
    logLevel: logLevel.NOTHING,
  }).admin();

  try {
    await admin.connect();

    const existing = new Set(await admin.listTopics());

    for (const definition of desired) {
      if (existing.has(definition.topic)) {
        continue;
      }

      const created = await admin.createTopics({
        topics: [definition],
        waitForLeaders: false,
      });

      if (created) {
        console.log(`Created ${definition.topic}`);
      }
    }

    await reportDrift(admin, desired);
    console.log(`Checked ${desired.length} Kafka topics`);
  } finally {
    await admin.disconnect();
  }
}

initialize().catch((error) => {
  console.error(`Kafka Init failed: ${error.message}`);
  process.exitCode = 1;
});
