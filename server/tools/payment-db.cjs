const migrations = require('../apps/payment/migrations/index.cjs');
const { migratePostgres } = require('./postgres-db.cjs');

migratePostgres('Payment', migrations);
