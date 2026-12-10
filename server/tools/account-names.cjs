const {
  accountFullNameExpression,
} = require('../libs/utils/src/lib/account-name.util.ts');

const {
  AuthToolError,
  reportFailure,
  withIdentityDb,
} = require('./identity-db.cjs');

async function migrate() {
  if (process.argv.length !== 3 || process.argv[2] !== 'migrate') {
    throw new AuthToolError('Usage: node tools/account-names.cjs migrate');
  }

  const result = await withIdentityDb((db) =>
    db.collection('users').updateMany(
      {
        fullName: { $in: [null, /^\s*$/] },
        $expr: { $ne: [accountFullNameExpression, ''] },
      },
      [{ $set: { fullName: accountFullNameExpression } }],
    ),
  );

  process.stdout.write(`Backfilled ${result.modifiedCount} account names.\n`);
}

migrate().catch(reportFailure);
