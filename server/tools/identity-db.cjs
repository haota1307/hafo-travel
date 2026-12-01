const { existsSync } = require('node:fs');
const { loadEnvFile } = require('node:process');

const Redis = require('ioredis');
const { MongoClient } = require('mongoose').mongo;

const {
  roleAuthorizationCacheKey,
} = require('../libs/constants/src/lib/auth-storage.constants.ts');

const INITIAL_ADMIN_INDEX = 'auth_initial_administrator';

class AuthToolError extends Error {}

async function withIdentityDb(operation) {
  if (existsSync('.env')) {
    loadEnvFile('.env');
  }

  const { MONGODB_URL, IDENTITY_MONGODB_DB_NAME } = process.env;

  if (!MONGODB_URL || !IDENTITY_MONGODB_DB_NAME?.trim()) {
    throw new AuthToolError(
      'Set MONGODB_URL and IDENTITY_MONGODB_DB_NAME for the intended Identity database.',
    );
  }

  const client = new MongoClient(MONGODB_URL, {
    serverSelectionTimeoutMS: 10_000,
  });

  try {
    await client.connect();

    return await operation(client.db(IDENTITY_MONGODB_DB_NAME));
  } finally {
    await client.close();
  }
}

async function grantAdministratorPermissions(permissions) {
  await withIdentityDb(async (db) => {
    const roles = db.collection('role');
    const administrator = await roles.findOne(
      { name: 'administrator' },
      { projection: { _id: 1 } },
    );

    if (!administrator) {
      throw new AuthToolError(
        'The administrator role does not exist in the selected Identity database.',
      );
    }

    const redis = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT || 6379),
      lazyConnect: true,
      connectTimeout: 5000,
      commandTimeout: 1500,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });

    try {
      try {
        await redis.connect();
      } catch {
        throw new AuthToolError(
          'Could not connect to the selected Redis server.',
        );
      }

      const result = await roles.updateOne(
        { _id: administrator._id, name: 'administrator' },
        { $addToSet: { permissions: { $each: permissions } } },
      );

      if (result.matchedCount !== 1) {
        throw new AuthToolError(
          'The administrator role changed. Verify the role and rerun the command.',
        );
      }

      try {
        await redis.del(
          roleAuthorizationCacheKey(administrator._id.toHexString()),
        );
      } catch {
        throw new AuthToolError(
          'Permissions were saved. Check Redis and rerun the command to refresh the permission cache.',
        );
      }
    } finally {
      redis.disconnect();
    }
  });
}

function reportFailure(error) {
  const message =
    error instanceof AuthToolError
      ? error.message
      : 'Identity auth operation failed. Check the MongoDB connection, permissions and existing indexes.';

  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

module.exports = {
  AuthToolError,
  grantAdministratorPermissions,
  INITIAL_ADMIN_INDEX,
  reportFailure,
  withIdentityDb,
};
