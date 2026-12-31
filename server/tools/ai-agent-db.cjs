const { migratePostgres } = require('./postgres-db.cjs');
const migrations = require('../apps/ai-agent/migrations/index.cjs');

migratePostgres('AI_AGENT', migrations);
