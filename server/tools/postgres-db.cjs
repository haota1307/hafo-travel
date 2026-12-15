const { existsSync } = require('node:fs');
const { loadEnvFile } = require('node:process');

const { Client } = require('pg');
const { DataSource } = require('typeorm');

async function connect(options) {
  const client = new Client({ ...options, connectionTimeoutMillis: 5000 });

  try {
    await client.connect();

    return client;
  } catch (error) {
    await client.end();
    throw error;
  }
}

async function connectDatabase(options) {
  try {
    return await connect(options);
  } catch (error) {
    if (error.code !== '3D000') {
      throw error;
    }
  }

  const maintenance = await connect({ ...options, database: 'postgres' });

  try {
    const database = maintenance.escapeIdentifier(options.database);

    try {
      await maintenance.query(`CREATE DATABASE ${database}`);
    } catch (error) {
      if (error.code !== '42P04' && error.code !== '23505') {
        throw error;
      }
    }
  } finally {
    await maintenance.end();
  }

  return connect(options);
}

async function migrate(service, migrations) {
  if (existsSync('.env')) {
    loadEnvFile('.env');
  }

  const database =
    process.env[`${service.toUpperCase()}_POSTGRES_DATABASE`] ||
    service.toLowerCase();
  const host = process.env['TYPEORM_HOST'] || 'localhost';
  const port = Number(process.env['TYPEORM_PORT'] || 5432);
  const username = process.env['TYPEORM_USERNAME'] || 'postgres';
  const password = process.env['TYPEORM_PASSWORD'] || 'password';

  if (
    (process.env['TYPEORM_TYPE'] &&
      process.env['TYPEORM_TYPE'] !== 'postgres') ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    Buffer.byteLength(database) > 63 ||
    database.includes('\0')
  ) {
    process.stderr.write(
      `Check the PostgreSQL type, port and ${service} database name.\n`,
    );
    process.exitCode = 1;

    return;
  }

  const lock = await connectDatabase({
    host,
    port,
    user: username,
    password,
    database,
  });
  const source = new DataSource({
    type: 'postgres',
    host,
    port,
    username,
    password,
    database,
    migrations,
    migrationsTableName: `${service.toLowerCase()}_migrations`,
  });

  try {
    await lock.query('SELECT pg_advisory_lock($1, $2)', [42467, 1]);
    await source.initialize();
    const applied = await source.runMigrations({ transaction: 'all' });
    process.stdout.write(
      `Applied ${applied.length} ${service} migration(s).\n`,
    );
  } finally {
    try {
      if (source.isInitialized) {
        await source.destroy();
      }
    } finally {
      await lock.end();
    }
  }
}

function migratePostgres(service, migrations) {
  return migrate(service, migrations).catch((error) => {
    const code = typeof error.code === 'string' ? ` (${error.code})` : '';
    process.stderr.write(
      `${service} migration failed${code}. Check the PostgreSQL connection, database and permissions.\n`,
    );
    process.exitCode = 1;
  });
}

module.exports = { migratePostgres };
