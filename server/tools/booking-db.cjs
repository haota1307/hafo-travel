const { existsSync } = require('node:fs');
const { loadEnvFile } = require('node:process');

const { Client } = require('pg');
const { DataSource } = require('typeorm');

const {
  CreateInquiries1796083200000,
} = require('../apps/booking/migrations/1796083200000-create-inquiries.cjs');

const {
  SoftDeleteInquiries1796169600000,
} = require('../apps/booking/migrations/1796169600000-soft-delete-inquiries.cjs');
const {
  CreateToursAndDepartures1796256000000,
} = require('../apps/booking/migrations/1796256000000-create-tours-and-departures.cjs');
const {
  SeedPublicTours1796256000001,
} = require('../apps/booking/migrations/1796256000001-seed-public-tours.cjs');
const {
  SoftDeleteTours1796256000002,
} = require('../apps/booking/migrations/1796256000002-soft-delete-tours.cjs');
const {
  SoftDeleteDepartures1796256000003,
} = require('../apps/booking/migrations/1796256000003-soft-delete-departures.cjs');
const {
  AddDeparturePricingAndInquirySelection1796256000004,
} = require('../apps/booking/migrations/1796256000004-add-departure-pricing-and-inquiry-selection.cjs');
const {
  AddTourPublicId1796256000005,
} = require('../apps/booking/migrations/1796256000005-add-tour-public-id.cjs');
const {
  CreateIdempotency1796256000006,
} = require('../apps/booking/migrations/1796256000006-create-idempotency.cjs');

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

async function connectBooking(options) {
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

async function migrate() {
  if (existsSync('.env')) {
    loadEnvFile('.env');
  }

  const database = process.env['BOOKING_POSTGRES_DATABASE'] || 'booking';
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
      'Check the PostgreSQL type, port and Booking database name.\n',
    );
    process.exitCode = 1;

    return;
  }

  const lock = await connectBooking({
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
    migrations: [
      CreateInquiries1796083200000,
      SoftDeleteInquiries1796169600000,
      CreateToursAndDepartures1796256000000,
      SeedPublicTours1796256000001,
      SoftDeleteTours1796256000002,
      SoftDeleteDepartures1796256000003,
      AddDeparturePricingAndInquirySelection1796256000004,
      AddTourPublicId1796256000005,
      CreateIdempotency1796256000006,
    ],
    migrationsTableName: 'booking_migrations',
  });

  try {
    await lock.query('SELECT pg_advisory_lock($1, $2)', [42467, 1]);
    await source.initialize();
    const migrations = await source.runMigrations({ transaction: 'all' });
    process.stdout.write(
      `Applied ${migrations.length} Booking migration(s).\n`,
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

migrate().catch((error) => {
  const code = typeof error.code === 'string' ? ` (${error.code})` : '';
  process.stderr.write(
    `Booking migration failed${code}. Check the PostgreSQL connection, database and permissions.\n`,
  );
  process.exitCode = 1;
});
