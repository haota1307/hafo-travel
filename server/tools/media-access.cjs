const Redis = require('ioredis');

const {
  roleAuthorizationCacheKey,
} = require('../libs/constants/src/lib/auth-storage.constants.ts');
const {
  AuthToolError,
  reportFailure,
  withIdentityDb,
} = require('./identity-db.cjs');

const mediaPermissions = ['media.upload', 'media.get_by_id'];

async function migrate() {
  if (process.argv.length !== 3 || process.argv[2] !== 'migrate') {
    throw new AuthToolError('Usage: node tools/media-access.cjs migrate');
  }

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
      await redis.connect();
    } catch {
      redis.disconnect();
      throw new AuthToolError(
        'Could not connect to the selected Redis server.',
      );
    }

    try {
      const result = await roles.updateOne(
        { _id: administrator._id, name: 'administrator' },
        { $addToSet: { permissions: { $each: mediaPermissions } } },
      );

      if (result.matchedCount !== 1) {
        throw new AuthToolError(
          'The administrator role changed. Verify the role and rerun the command.',
        );
      }

      const cacheKey = roleAuthorizationCacheKey(
        administrator._id.toHexString(),
      );

      try {
        await redis.del(cacheKey);
      } catch {
        throw new AuthToolError(
          'Permissions were saved. Check Redis and rerun the command to refresh the permission cache.',
        );
      }
    } finally {
      redis.disconnect();
    }
  });

  process.stdout.write('The administrator can upload and read media.\n');
}

migrate().catch(reportFailure);
