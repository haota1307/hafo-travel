const {
  AuthToolError,
  grantAdministratorPermissions,
  reportFailure,
} = require('./identity-db.cjs');

async function migrate() {
  if (process.argv.length !== 3 || process.argv[2] !== 'migrate') {
    throw new AuthToolError('Usage: node tools/knowledge-access.cjs migrate');
  }

  await grantAdministratorPermissions([
    'UI:dashboard/knowledge',
    'knowledge.read',
    'knowledge.create',
    'knowledge.update',
    'knowledge.delete',
  ]);
  process.stdout.write(
    'Knowledge base permissions granted to the administrator.\n',
  );
}

migrate().catch(reportFailure);
